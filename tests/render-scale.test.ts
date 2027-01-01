import assert from "node:assert/strict";
import test from "node:test";
import { MAZE_DEPTH } from "../src/game/constants.ts";
import { createRun } from "../src/game/state.ts";
import { inSwarmRange, RenderScale, type RenderPhase } from "../src/platform/render-scale.ts";

function slowFrames(scale: RenderScale, phase: RenderPhase, count = 9) {
  for (let i = 0; i < count; i++) scale.update(0.024, phase);
}

test("large 1x displays start at the swarm budget and reduce further on sustained slowdown", () => {
  const scale = new RenderScale();
  scale.resize(1920, 1080, 1);
  slowFrames(scale, "dive", 60);
  assert.equal(scale.dpr, 1);
  scale.update(0.016, "swarm");
  assert.equal(scale.dpr, 5 / 6);
  slowFrames(scale, "swarm", 8);
  for (let i = 0; i < 37; i++) scale.update(0.016, "swarm");
  slowFrames(scale, "swarm", 8);
  assert.equal(scale.dpr, 5 / 6);
  scale.update(0.03, "swarm");
  assert.equal(scale.dpr, 2 / 3);
  scale.update(0.016, "dive");
  assert.equal(scale.dpr, 1);
});

test("leaving the swarm restores the previous dive scale, then the title restores native scale", () => {
  const scale = new RenderScale();
  scale.resize(1280, 720, 2);
  scale.update(0.016, "dive");
  slowFrames(scale, "dive");
  assert.equal(scale.dpr, 1.25);
  scale.update(0.016, "swarm");
  slowFrames(scale, "swarm");
  assert.equal(scale.dpr, 1);
  scale.resize(960, 540, 2);
  assert.equal(scale.dpr, 4 / 3);
  scale.update(0.016, "dive");
  assert.equal(scale.dpr, 5 / 3);
  scale.update(0.016, "title");
  assert.equal(scale.dpr, 2);
});

test("the swarm never upscales small canvases or carries slow frames into a dive", () => {
  const scale = new RenderScale();
  scale.resize(800, 450, 1);
  scale.update(0.016, "swarm");
  slowFrames(scale, "swarm");
  assert.equal(scale.dpr, 1);
  scale.resize(1280, 720, 2);
  slowFrames(scale, "swarm", 8);
  scale.update(0.03, "dive");
  slowFrames(scale, "dive", 8);
  assert.equal(scale.dpr, 2);
});

test("high-DPI displays enter the swarm at the dive budget without waiting for slow frames", () => {
  const scale = new RenderScale();
  scale.resize(1600, 900, 2);
  scale.update(0.016, "dive");
  assert.equal(scale.dpr, 2);
  scale.update(0.016, "swarm");
  assert.equal(scale.dpr, 1);
  scale.update(0.016, "dive");
  assert.equal(scale.dpr, 2);
  scale.update(0.016, "swarm");
  slowFrames(scale, "swarm");
  scale.update(0.016, "title");
  assert.equal(scale.dpr, 2);
});

test("the render budget covers the approach and ends when the last row passes", () => {
  const run = createRun({});
  assert.equal(inSwarmRange(run), false);
  run.depth = MAZE_DEPTH - 15;
  assert.ok(inSwarmRange(run));
  run.depth = MAZE_DEPTH;
  assert.ok(inSwarmRange(run));
  run.mazeDone = true;
  assert.equal(inSwarmRange(run), false);
});

test("three consecutive stalls reduce the swarm scale early, isolated stalls do not", () => {
  const scale = new RenderScale();
  scale.resize(1600, 900, 1);
  scale.update(0.016, "swarm");
  for (const dt of [0.033, 0.033, 0.016, 0.033, 0.033]) scale.update(dt, "swarm");
  assert.equal(scale.dpr, 1);
  scale.update(0.033, "swarm");
  assert.equal(scale.dpr, 0.8);
});
