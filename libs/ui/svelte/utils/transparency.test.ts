import assert from "node:assert/strict";
import { test } from "node:test";

import { clampTransparency, resolveBarAlpha } from "./transparency.ts";

test("keeps a transparency that is already in range", () => {
  assert.equal(clampTransparency(50), 50);
  assert.equal(clampTransparency(0), 0);
  assert.equal(clampTransparency(100), 100);
});

test("clamps a transparency that is out of range", () => {
  assert.equal(clampTransparency(-20), 0);
  assert.equal(clampTransparency(180), 100);
});

test("accepts a transparency stored as a string", () => {
  assert.equal(clampTransparency("75"), 75);
});

test("falls back when the transparency is not a number", () => {
  assert.equal(clampTransparency(undefined, 80), 80);
  assert.equal(clampTransparency(null, 80), 80);
  assert.equal(clampTransparency("abc", 80), 80);
  assert.equal(clampTransparency(Number.NaN, 80), 80);
});

test("uses the user transparency when the bar is transparent", () => {
  assert.equal(resolveBarAlpha(true, 40, 0.8), 0.4);
});

test("uses the theme default when the bar is not transparent", () => {
  assert.equal(resolveBarAlpha(false, 40, 0.8), 0.8);
});

test("falls back to the given percentage when the transparency is not a number", () => {
  assert.equal(resolveBarAlpha(true, undefined, 0.8, 80), 0.8);
});
