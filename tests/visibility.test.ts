import assert from "node:assert/strict";
import test from "node:test";
import { H, W } from "../src/game/constants.ts";
import { wallInset } from "../src/game/rules.ts";
import {
  intersectsViewport,
  scene,
  setSceneBounds,
  shakeTransform,
} from "../src/render/visibility.ts";

test("wide desktop scenes show wildlife and lights beyond both playfield edges", (t) => {
  t.after(() => setSceneBounds(0, 1, false));
  setSceneBounds(80, 0.75, false);
  assert.deepEqual(scene, { left: -108, right: W + 108, width: W + 216 });
  assert.ok(intersectsViewport(-130, 500, 30));
  assert.ok(intersectsViewport(W + 130, 500, 30));
  assert.equal(intersectsViewport(W + 140, 500, 30), false);

  setSceneBounds(80, 0.75, true);
  assert.equal(scene.width, W);
  assert.equal(intersectsViewport(-130, 500, 30), false);
  setSceneBounds(0, 1, false);
  assert.equal(scene.width, W);
});

test("trench walls enter from the window edges and meet the same gameplay bounds", () => {
  assert.ok(wallInset(150, 320) < -320);
  assert.ok(wallInset(190, 320) < wallInset(190));
  assert.equal(wallInset(220, 320), wallInset(220));
  assert.equal(wallInset(300, 320), wallInset(300));
});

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
