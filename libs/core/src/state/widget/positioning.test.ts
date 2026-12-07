import assert from "node:assert/strict";
import { test } from "node:test";

import { Alignment } from "../../../gen/types/Alignment.ts";
import { flipAcrossAnchor } from "./positioning.ts";

/** A 1920x1080 monitor at the origin, the common desktop case. */
const monitor = { rect: { left: 0, top: 0, right: 1920, bottom: 1080 } };

test("flips a popup that does not fit below its anchor but fits above it", () => {
  // 600px screen, anchor at 420 (a toolbar sitting low), 300px popup: 180px below, 420 above
  const screen = { rect: { left: 0, top: 0, right: 1920, bottom: 600 } };
  const result = flipAcrossAnchor(
    { x: 100, y: 420, width: 300, height: 300 },
    { x: 100, y: 420, originY: Alignment.Start },
    screen,
  );
  assert.equal(result.y, 420 - 300, "it must hang above the anchor instead");
});

test("flips a popup that does not fit above its anchor but fits below it", () => {
  // 700px screen, anchor at 200 (a dock sitting high), 300px popup: only 200px above
  const screen = { rect: { left: 0, top: 0, right: 1920, bottom: 700 } };
  const result = flipAcrossAnchor(
    { x: 100, y: 200 - 300, width: 300, height: 300 },
    { x: 100, y: 200, originY: Alignment.End },
    screen,
  );
  assert.equal(result.y, 200, "it must hang below the anchor instead");
});

test("does not flip when the popup fits on the requested side", () => {
  const result = flipAcrossAnchor(
    { x: 100, y: 48, width: 300, height: 400 },
    { x: 100, y: 48, originY: Alignment.Start },
    monitor,
  );
  assert.equal(result.y, 48);
});

test("keeps the frame when the popup does not fit on either side", () => {
  // a 200px tall screen cannot take an 800px popup anywhere, fitIntoMonitor clamps it later
  const screen = { rect: { left: 0, top: 0, right: 1920, bottom: 200 } };
  const result = flipAcrossAnchor(
    { x: 100, y: 80, width: 300, height: 800 },
    { x: 100, y: 80, originY: Alignment.Start },
    screen,
  );
  assert.equal(result.y, 80, "flipping must not move it into a worse spot");
});

test("respects a monitor that does not start at the origin", () => {
  // second monitor placed to the right of the primary one
  const second = { rect: { left: 1920, top: 0, right: 3840, bottom: 600 } };
  const result = flipAcrossAnchor(
    { x: 2000, y: 420, width: 300, height: 300 },
    { x: 2000, y: 420, originY: Alignment.Start },
    second,
  );
  assert.equal(result.y, 420 - 300);
});

test("flips a popup without an explicit origin by its position relative to the anchor", () => {
  // no originY at all: the popup opens downwards, so it has to flip above the anchor
  const screen = { rect: { left: 0, top: 0, right: 1920, bottom: 600 } };
  const result = flipAcrossAnchor(
    { x: 100, y: 420, width: 300, height: 300 },
    { x: 100, y: 420, originY: null },
    screen,
  );
  assert.equal(result.y, 420 - 300, "it must hang above the anchor instead");
});

test("does not flip a popup without an explicit origin that opens upwards", () => {
  // no originY and the popup already hangs from the anchor upwards: it cannot go lower
  const screen = { rect: { left: 0, top: 0, right: 1920, bottom: 600 } };
  const result = flipAcrossAnchor(
    { x: 100, y: 120, width: 300, height: 300 },
    { x: 100, y: 420, originY: null },
    screen,
  );
  assert.equal(result.y, 120, "it must stay where it is");
});
