import { invoke, SeelenCommand, Widget } from "@seelen-ui/lib";
import { Alignment, type ContextMenu, type SysTrayIcon, SystrayIconAction } from "@seelen-ui/lib/types";
import { get } from "svelte/store";
import { t } from "./i18n";

/** Event the context menu widget uses to report a click back to its owner. */
const CALLBACK_EVENT = "system-tray::context_menu_action";

interface CallbackPayload {
  key: string;
  meta?: unknown;
}

interface MenuMeta {
  sessionId: string;
  promoted: boolean;
}

Widget.self.webview.listen<CallbackPayload>(CALLBACK_EVENT, ({ payload }) => {
  const { key, meta } = payload;
  if (!meta) {
    return;
  }

  const { sessionId, promoted } = meta as MenuMeta;

  if (key === "pin") {
    // the panel is hidden while the menu is open, but the command is stateless so the
    // toggle still applies and the icons refresh through the tray change event
    invoke(SeelenCommand.SetSystemTrayIconPromoted, {
      id: sessionId,
      promoted: !promoted,
    }).catch(console.error);
    return;
  }

  // forward the interaction to the app, which draws its own menu
  const action = key === "app_menu" ? SystrayIconAction.RightClick : SystrayIconAction.LeftClick;
  invoke(SeelenCommand.SendSystemTrayIconAction, { id: sessionId, action }).catch(console.error);
});

/**
 * Opens the menu of a tray icon: the pin toggle plus the actions of the icon itself, so the
 * grid mode keeps offering everything the list mode offers.
 */
export function openTrayIconContextMenu(item: SysTrayIcon): void {
  const tr = get(t);
  const label = item.tooltip || item.guid || `${item.windowHandle}::${item.uid}`;

  const menu: ContextMenu = {
    identifier: crypto.randomUUID(),
    meta: { sessionId: item.sessionId, promoted: item.isPromoted } satisfies MenuMeta,
    items: [
      {
        type: "Item",
        key: "pin",
        label: item.isPromoted ? tr("unpin") : tr("pin"),
        icon: item.isPromoted ? "TbPinnedOff" : "TbPin",
        callbackEvent: CALLBACK_EVENT,
        // icons without a persistent key can not be pinned nor sorted
        disabled: !item.key,
      },
      { type: "Separator" },
      {
        type: "Item",
        key: "open_menu",
        label: tr("open_menu"),
        icon: "TbClick",
        callbackEvent: CALLBACK_EVENT,
      },
      {
        type: "Item",
        key: "app_menu",
        label: tr("app_menu", { name: label }),
        icon: "TbMenu2",
        callbackEvent: CALLBACK_EVENT,
      },
    ],
  };

  invoke(SeelenCommand.TriggerContextMenu, {
    menu: { ...menu, alignX: Alignment.Start, alignY: Alignment.Start },
    forwardTo: null,
  }).catch(console.error);
}
