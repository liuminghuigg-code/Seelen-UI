import { Settings } from "@seelen-ui/lib";
import { lazyRune } from "libs/ui/svelte/utils";
import { dateOnlyFormat } from "libs/ui/svelte/runes/dateFormat.ts";
import { locale } from "./i18n";

import "moment/min/locales";
import moment from "moment";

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

const momentJsLangMap: Record<string, string> = { no: "nb" };

/** The default date shown when the user format has no date part at all. */
const DEFAULT_DATE_FORMAT = "dddd MMM D";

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

  /**
   * The date of the given moment, formatted with the app-wide date format.
   *
   * The clock shows the time on its own, so only the date part of the format is used: the
   * user format usually mixes both (`dddd MMM D HH:mm`).
   */
  formatedDate(date: Date): string {
    const lang = settings.value.language;
    const momentLang = momentJsLangMap[lang] || lang.toLowerCase();

    const dateFormat = dateOnlyFormat(settings.value.dateFormat) || DEFAULT_DATE_FORMAT;
    return moment(date).locale(momentLang).format(dateFormat);
  }
}

export const clockState = new ClockState();
