import { invoke, RuntimeStyleSheet, SeelenCommand, Widget } from "@seelen-ui/lib";
import { Alignment, type AppBarEdge, FancyToolbarSide, HideMode, type WidgetId } from "@seelen-ui/lib/types";
import { isTouchPrimary } from "libs/ui/svelte/utils/signals.svelte.ts";
import { locale } from "../i18n/index.ts";
import { declareDocumentAsLayeredHitbox } from "libs/ui/react/utils/layered.ts";
import { systemState } from "./system.svelte.ts";
import { settings as _settings } from "./getters.svelte.ts";
import { dateState } from "libs/ui/svelte/runes/date.svelte.ts";
import { rootEffectAsync } from "libs/ui/svelte/utils/RootEffect.svelte.ts";
import { clampTransparency, resolveBarAlpha } from "libs/ui/svelte/utils/transparency.ts";

/** Alpha the theme uses for the toolbar background when transparency is off. */
const DEFAULT_TOOLBAR_ALPHA = 0.9;

let isWidgetReady = $state(false);

const widgetRect = $derived.by(() => {
  const { itemSize, margin, padding } = settingsState;
  const height = Math.round(
    (itemSize + padding * 2 + margin * 2) * systemState.currentMonitor.scaleFactor,
  );
  const rect = { ...systemState.currentMonitor.rect };

  if (settingsState.position === FancyToolbarSide.Top) {
    rect.bottom = systemState.currentMonitor.rect.top + height;
  } else if (settingsState.position === FancyToolbarSide.Bottom) {
    rect.top = systemState.currentMonitor.rect.bottom - height;
  }
  return rect;
});

class SettingsState {
  tooltipY = $derived(
    settingsState.position === FancyToolbarSide.Bottom ? settingsState.widgetRect.top : settingsState.widgetRect.bottom,
  );

  popupAlignY = $derived(
    settingsState.position === FancyToolbarSide.Bottom ? Alignment.End : Alignment.Start,
  );

  get isReady() {
    return isWidgetReady;
  }

  set isReady(v: boolean) {
    isWidgetReady = v;
  }

  get widgetRect() {
    return widgetRect;
  }

  get value() {
    return _settings.value.byWidget["@seelen/fancy-toolbar"];
  }

  get allByWidget() {
    return _settings.value.byWidget;
  }

  get itemSize(): number {
    return this.value.itemSize;
  }
  get margin(): number {
    return this.value.margin;
  }
  get padding(): number {
    return this.value.padding;
  }
  get position(): FancyToolbarSide {
    return this.value.position;
  }
  get hideMode(): HideMode {
    return this.value.hideMode;
  }
  get delayToHide(): number {
    return this.value.delayToHide;
  }
  get delayToShow(): number {
    return this.value.delayToShow;
  }

  /** Whether the bar is drawn without its own background. */
  get transparent(): boolean {
    return !!this.value.transparent;
  }

  /** Whether the bar hides while a fullscreen app is on its monitor. */
  get hideOnFullscreen(): boolean {
    const value = this.value.hideOnFullscreen;
    // absent means "not configured yet", hiding on fullscreen is on by default
    return value === undefined || value === null ? true : !!value;
  }

  /** Background strength when transparent, 0 (invisible) to 100 (opaque). */
  get transparency(): number {
    return clampTransparency(this.value.transparency);
  }

  /** Whether hovering a tray icon previews the windows of its app. */
  get trayHoverPreview(): boolean { // the flag lives on the tray widget, which is the one owning the icons being previewed
    const trayConfig = _settings.value.byWidget["@seelen/system-tray" as WidgetId] as
      | Record<string, unknown>
      | undefined;
    const value = trayConfig?.hoverPreview;
    // absent means "not configured yet", the feature is on by default
    return value === undefined || value === null ? true : !!value;
  }
}

export const settingsState = new SettingsState();

$effect.root(() => {
  $effect(() => {
    locale.set(_settings.value.language);
    dateState.setLang(_settings.value.language);
    dateState.setFormat(_settings.value.dateFormat);
  });
});

async function updateWidgetPosition() {
  const rect = widgetRect;
  const isTouch = isTouchPrimary.value;
  const hideMode = settingsState.hideMode;
  const position = settingsState.position;
  const isReady = settingsState.isReady;

  await Widget.self.setPosition(rect);

  if (!isReady) {
    return;
  }

  if (hideMode === HideMode.Never || isTouch) {
    await invoke(SeelenCommand.RegisterAppBar, {
      rect,
      edge: position as unknown as AppBarEdge,
    });
  } else {
    await invoke(SeelenCommand.UnregisterAppBar);
  }
}

Widget.self.attachPosition();
Widget.self.preReadyTasks.push(rootEffectAsync(updateWidgetPosition));

$effect.root(() => {
  $effect(() => {
    const { itemSize, margin, padding } = settingsState;
    const sheet = new RuntimeStyleSheet("@config/fancy-toolbar");
    sheet.addVariable("--config-item-size", `${itemSize}px`);
    sheet.addVariable("--config-margin", `${margin}px`);
    sheet.addVariable("--config-padding", `${padding}px`);
    sheet.addVariable("--config-height", `${itemSize + padding * 2 + margin * 2}px`);
    // Alpha of the bar background, resolved here so the stylesheet only has to read a
    // number: the switch picks the user value, otherwise the theme default is kept.
    sheet.addVariable(
      "--config-alpha",
      String(
        resolveBarAlpha(
          settingsState.transparent,
          settingsState.transparency,
          DEFAULT_TOOLBAR_ALPHA,
        ),
      ),
    );
    sheet.applyToDocument();
  });

  $effect(() => {
    if (isTouchPrimary.value) return;

    let unlisten: (() => void) | null = null;
    declareDocumentAsLayeredHitbox({
      getPhysicalRect: () => {
        const r = widgetRect;
        return { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top };
      },
    }).then((unlistenFn) => {
      unlisten = unlistenFn;
    });

    return () => {
      unlisten?.();
    };
  });
});
