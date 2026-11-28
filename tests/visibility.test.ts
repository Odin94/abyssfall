import assert from "node:assert/strict";
import test from "node:test";
import { H, W } from "../src/game/constants.ts";
import { intersectsViewport } from "../src/render/visibility.ts";

test("culling keeps sprite and light edges that can still reach the viewport", () => {
  assert.equal(intersectsViewport(100, H + 75, 60), false);
  assert.ok(intersectsViewport(100, H + 75, 100));
  assert.equal(intersectsViewport(W + 65, 200, 60), false);
  assert.ok(intersectsViewport(W + 65, 200, 60, 10));
  assert.equal(intersectsViewport(100, -75, 60, 15), false);
});
