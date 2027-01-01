import assert from "node:assert/strict";
import test from "node:test";
import { H, W } from "../src/game/constants.ts";
import { wallInset } from "../src/game/rules.ts";
import {
  frostEdgeFade,
  intersectsViewport,
  scene,
  setSceneBounds,
  shakeTransform,
} from "../src/render/visibility.ts";

test("frost fades at the window edges and stays visible across the wide-screen margins", (t) => {
  t.after(() => setSceneBounds(0, 1, false));
  for (const offX of [0, 80, 240]) {
    setSceneBounds(offX, 0.75, false);
    for (const distance of [-1, 0, 6, 18, 30, 60]) {
      const expected = distance <= 6 ? 0 : distance === 18 ? 0.5 : 1;
      assert.equal(frostEdgeFade(scene.left + distance), expected);
      assert.equal(frostEdgeFade(scene.right - distance - 2), expected);
    }
    if (offX > 0) assert.equal(frostEdgeFade(0), 1);
  }
});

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

test("frost fades at the fixed screen edges during a swarm impact", (t) => {
  t.after(() => setSceneBounds(0, 1, false));
  setSceneBounds(80, 0.75, false);
  for (const extreme of [0, 1]) {
    const shake = shakeTransform(1, () => extreme);
    const left = (scene.left - shake.x) / shake.scale;
    const right = (scene.right - shake.x) / shake.scale;
    assert.equal(frostEdgeFade(left - 1, shake), 0);
    assert.equal(frostEdgeFade(right - 1, shake), 0);
    assert.equal(frostEdgeFade(W / 2, shake), 1);
  }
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
