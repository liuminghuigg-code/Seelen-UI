import assert from "node:assert/strict";
import { test } from "node:test";

import { dateOnlyFormat } from "./dateFormat.ts";

test("keeps the date part and drops the time of the default format", () => {
  assert.equal(dateOnlyFormat("dddd MMM D HH:mm"), "dddd MMM D");
});

test("drops the time of the old default format and its trailing separator", () => {
  // the comma of `ddd D MMM, hh:mm A` is left behind by the removed time
  assert.equal(dateOnlyFormat("ddd D MMM, hh:mm A"), "ddd D MMM");
});

test("keeps a format that has no time at all", () => {
  assert.equal(dateOnlyFormat("YYYY-MM-DD"), "YYYY-MM-DD");
});

test("keeps the escaped literals as they are", () => {
  assert.equal(dateOnlyFormat("[at] HH:mm"), "[at]");
  assert.equal(dateOnlyFormat("dddd MMM D [at] HH:mm"), "dddd MMM D [at]");
});

test("drops the seconds but keeps the minutes that are part of the date", () => {
  // `m` is the minutes and `M` is the month, the case matters
  assert.equal(dateOnlyFormat("HH:mm:ss"), "");
  assert.equal(dateOnlyFormat("D/M/YYYY"), "D/M/YYYY");
});

test("returns an empty format when there is no date part", () => {
  assert.equal(dateOnlyFormat("HH:mm"), "");
  assert.equal(dateOnlyFormat(""), "");
});

test("drops a leading separator left behind by the removed time", () => {
  assert.equal(dateOnlyFormat("HH:mm - ddd"), "ddd");
});
