import assert from "node:assert/strict";
import test from "node:test";
import { H, W } from "../src/game/constants.ts";
import { intersectsViewport, shakeTransform } from "../src/render/visibility.ts";

test("splash and impact shakes keep the stage covered at both extremes", () => {
  const epsilon = 1e-9;
  for (const strength of [0.3, 2.5]) {
    for (const extreme of [0, 1]) {
      const { scale, x, y } = shakeTransform(strength, () => extreme);
      assert.ok(x <= 0 && y <= 0);
      assert.ok(x + W * scale >= W - epsilon && y + H * scale >= H - epsilon);
    }
  }
});

test("culling keeps sprite and light edges that can still reach the viewport", () => {
  assert.equal(intersectsViewport(100, H + 75, 60), false);
  assert.ok(intersectsViewport(100, H + 75, 100));
  assert.equal(intersectsViewport(W + 65, 200, 60), false);
  assert.ok(intersectsViewport(W + 65, 200, 60, 10));
  assert.equal(intersectsViewport(100, -75, 60, 15), false);
});
