/**
 * Helpers to work with the app-wide date format.
 *
 * The date format is a moment format string, and it usually mixes date and time
 * (the default is `dddd MMM D HH:mm`). Widgets that show the time on their own
 * (the clock) only need the date part of it, so the time tokens have to be
 * removed from the format.
 */

/**
 * Moment tokens that describe a time instead of a date.
 *
 * The case matters: `M` is the month and `m` is the minutes, `D` is the day of
 * the month and `d` is the weekday.
 */
const TIME_TOKENS = new Set([
  "H",
  "HH",
  "h",
  "hh",
  "k",
  "kk",
  "m",
  "mm",
  "s",
  "ss",
  "S",
  "SS",
  "SSS",
  "SSSS",
  "SSSSS",
  "A",
  "a",
  "Z",
  "ZZ",
  "z",
  "X",
  "x",
]);

/**
 * The `T` of an ISO date-time (`2024-01-31T10:00`). It only makes sense
 * between a date and a time, so it is removed together with the time.
 */
const ISO_SEPARATOR = "T";

/**
 * The separators that are dropped when they surround a removed time token.
 *
 * The dash is the last one so it is not read as a range.
 */
const SEPARATORS = "\\s,;:.·\\-–—";

/**
 * Placeholder left where a time token was removed, so the separators around it
 * can be cleaned up afterwards.
 */
const REMOVED = "\u0000";

/**
 * Extracts the date part of a moment format.
 *
 * The time tokens are dropped and the separators they left behind are cleaned
 * up, so `dddd MMM D HH:mm` becomes `dddd MMM D` and `ddd D MMM, hh:mm A`
 * becomes `ddd D MMM`.
 *
 * Returns an empty string when the format has no date part at all (e.g. it is
 * only `HH:mm`), so the caller can fall back to its own default.
 */
export function dateOnlyFormat(format: string): string {
  if (!format) {
    return "";
  }

  const tokens = tokenize(format);

  // The ISO separator is only dropped when there is a time to remove with it,
  // otherwise it is a literal character of the date.
  const hasTime = tokens.some((token) => TIME_TOKENS.has(token.value));

  let out = "";
  for (const token of tokens) {
    if (TIME_TOKENS.has(token.value)) {
      out += REMOVED;
      continue;
    }
    if (token.value === ISO_SEPARATOR && hasTime) {
      out += REMOVED;
      continue;
    }
    out += token.raw;
  }

  return cleanupSeparators(out);
}

interface Token {
  /** The raw text of the token, as it appears in the format. */
  raw: string;
  /** The normalized token, used to look it up in the token sets. */
  value: string;
}

/**
 * Splits a moment format into its tokens and literals.
 *
 * The escaped literals (`[...]` and `\x`) are kept as a single token, so their
 * content is never mistaken for a format token.
 */
function tokenize(format: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;

  while (index < format.length) {
    const char = format[index]!;

    // `[...]` is an escaped literal
    if (char === "[") {
      const end = format.indexOf("]", index);
      if (end === -1) {
        tokens.push({ raw: format.slice(index), value: format.slice(index) });
        break;
      }
      tokens.push({ raw: format.slice(index, end + 1), value: format.slice(index, end + 1) });
      index = end + 1;
      continue;
    }

    // `\x` is an escaped literal too
    if (char === "\\") {
      tokens.push({ raw: format.slice(index, index + 2), value: format.slice(index, index + 2) });
      index += 2;
      continue;
    }

    // A token is a run of the same letter, with the exception of `Do`
    if (/[A-Za-z]/.test(char)) {
      let end = index;
      while (end < format.length && format[end] === char) {
        end++;
      }
      let value = format.slice(index, end);
      if (value === "D" && format[end] === "o") {
        value = "Do";
        end++;
      }

      tokens.push({ raw: format.slice(index, end), value });
      index = end;
      continue;
    }

    tokens.push({ raw: char, value: char });
    index++;
  }

  return tokens;
}

/**
 * Removes the separators that were left behind by the removed time tokens.
 *
 * A run of separators around a removed token is dropped, so the dangling `:` of
 * `HH:mm` and the trailing comma of `ddd D MMM, hh:mm A` do not end up in the
 * date. A single space is kept between two date parts, so `HH:mm ddd MMM` keeps
 * the space that separated them.
 */
function cleanupSeparators(text: string): string {
  return text
    .replace(new RegExp(`(?:[${SEPARATORS}])*${REMOVED}+(?:[${SEPARATORS}])*`, "g"), " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}
