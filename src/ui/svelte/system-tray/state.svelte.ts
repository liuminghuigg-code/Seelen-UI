import { invoke, SeelenCommand, SeelenEvent, Settings, subscribe } from "@seelen-ui/lib";
import type { SysTrayIcon } from "@seelen-ui/lib/types";
import { lazyRune } from "libs/ui/svelte/utils";
import { locale } from "./i18n";

const trayItems = lazyRune<SysTrayIcon[]>(() => invoke(SeelenCommand.GetSystemTrayIcons));
// listen first, so a change emitted while the icons are fetched is not lost
await subscribe(SeelenEvent.SystemTrayChanged, trayItems.setByPayload);

const settings = lazyRune(() => Settings.getAsync());
Settings.onChange((s) => (settings.value = s));

await Promise.all([trayItems.init(), settings.init()]);

$effect.root(() => {
  $effect(() => {
    locale.set(settings.value.language);
  });
});

/** Layout of the tray popup: a vertical list (default) or a grid of icons. */
export type TrayLayout = "list" | "grid";

class TrayState {
  get trayItems() {
    return trayItems.value;
  }

  get layout(): TrayLayout {
    return settings.value.getCurrentWidgetConfig().layout === "grid" ? "grid" : "list";
  }
}

export const state = new TrayState();
