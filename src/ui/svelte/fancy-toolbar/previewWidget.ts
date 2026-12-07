import { invoke, SeelenCommand, Widget } from "@seelen-ui/lib";
import { Alignment, FancyToolbarSide, TriggerSource, type WidgetId } from "@seelen-ui/lib/types";
import { settingsState } from "./state/settings.svelte";

/** Hover time on a tray icon before its windows are previewed. */
const HOVER_DWELL_MS = 400;
/**
 * Moving from an icon whose preview is open straight onto another one (within this time)
 * switches the preview instantly, like the native taskbar.
 */
const HOVER_SWITCH_MS = 250;

let hoverPreviewItem: HTMLElement | null = null;
let hoverPreviewLeftAt = -Infinity;

/** Delay before a hovered tray icon opens its preview. */
export function hoverPreviewDelay(): number {
  return performance.now() - hoverPreviewLeftAt < HOVER_SWITCH_MS ? 0 : HOVER_DWELL_MS;
}

/** Call when the cursor leaves a tray icon. */
export function onHoverPreviewItemLeave(itemEl: HTMLElement): void {
  if (itemEl === hoverPreviewItem) {
    hoverPreviewLeftAt = performance.now();
  }
}

/**
 * Opens the windows preview anchored to a tray icon.
 *
 * The preview lists every window of the icon's app (one entry per conversation for chat apps),
 * with the same interactions as the taskbar: focus on click, close on the cross or middle click.
 */
export async function triggerPreviewWidget(
  itemEl: HTMLElement,
  hwnds: string[],
  hover = false,
): Promise<void> {
  if (hwnds.length === 0) {
    return;
  }

  hoverPreviewItem = hover ? itemEl : null;
  hoverPreviewLeftAt = -Infinity;

  const origin = await Widget.self.window.outerPosition();
  if (!itemEl.isConnected || (hover && !itemEl.matches(":hover"))) return;

  const elRect = itemEl.getBoundingClientRect();
  const toPhysical = (n: number) => Math.round(n * globalThis.devicePixelRatio);

  const viewRect = {
    left: origin.x + toPhysical(elRect.left),
    top: origin.y + toPhysical(elRect.top),
    right: origin.x + toPhysical(elRect.right),
    bottom: origin.y + toPhysical(elRect.bottom),
  };

  const isTop = settingsState.position === FancyToolbarSide.Top;

  return invoke(SeelenCommand.TriggerWidget, {
    payload: {
      id: "@seelen/weg-preview" as WidgetId,
      desiredPosition: {
        x: Math.round((viewRect.left + viewRect.right) / 2),
        y: isTop ? viewRect.bottom : viewRect.top,
      },
      alignX: Alignment.Center,
      alignY: isTop ? Alignment.Start : Alignment.End,
      source: hover ? TriggerSource.Hover : TriggerSource.Click,
      anchorRect: viewRect,
      customArgs: {
        hwnds,
        // the tray preview is denser than the dock one
        variant: "tray",
      },
    },
  });
}
