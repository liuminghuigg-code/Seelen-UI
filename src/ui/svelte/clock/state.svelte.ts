import { Settings } from "@seelen-ui/lib";
import { lazyRune } from "libs/ui/svelte/utils";
import { locale } from "./i18n";

const settings = lazyRune(() => Settings.getAsync());
Settings.onChange((s) => (settings.value = s));

await settings.init();

$effect.root(() => {
  $effect(() => {
    locale.set(settings.value.language);
  });
});

export type ClockStyle = "simple" | "progress" | "digital" | "date" | "flip" | "pixel";

const STYLES: ClockStyle[] = ["simple", "progress", "digital", "date", "flip", "pixel"];

class ClockState {
  get language(): string {
    return settings.value.language;
  }

  get showSeconds(): boolean {
    return settings.value.getCurrentWidgetConfig().showSeconds === true;
  }

  get hourFormat(): "12h" | "24h" {
    return settings.value.getCurrentWidgetConfig().hourFormat === "12h" ? "12h" : "24h";
  }

  get style(): ClockStyle {
    const raw = settings.value.getCurrentWidgetConfig().clockStyle;
    return STYLES.includes(raw as ClockStyle) ? (raw as ClockStyle) : "digital";
  }
}

export const clockState = new ClockState();
