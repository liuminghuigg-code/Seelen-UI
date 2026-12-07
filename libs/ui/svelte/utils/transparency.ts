/**
 * Helpers to normalize the user transparency setting.
 *
 * The transparency of the bars (dock, toolbar) is stored as a percentage of the
 * background opacity: 0 is invisible and 100 is fully opaque. The value comes
 * from the settings file, so it can be missing or malformed, and it always has
 * to end up as a number the CSS can use.
 */

/**
 * Clamps a transparency percentage into the `0..100` range.
 *
 * @param value the raw value, which can be anything the settings file holds.
 * @param fallback the percentage used when the value is not a number.
 */
export function clampTransparency(value: unknown, fallback = 90): number {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }

  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return Math.min(100, Math.max(0, n));
}

/**
 * Resolves the alpha of a bar background.
 *
 * When the bar is transparent the user value is used, otherwise the theme
 * default is kept, so the bar is never invisible by accident.
 *
 * @param transparent whether the user enabled transparency for the bar.
 * @param value the raw transparency percentage from the settings.
 * @param defaultAlpha the alpha used when the bar is not transparent.
 * @param fallback the percentage used when the value is not a number.
 */
export function resolveBarAlpha(
  transparent: boolean,
  value: unknown,
  defaultAlpha: number,
  fallback = 90,
): number {
  return transparent ? clampTransparency(value, fallback) / 100 : defaultAlpha;
}
