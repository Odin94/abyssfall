import assert from "node:assert/strict";
import test from "node:test";
import { DARK_GAME_DEPTH, H, MAZE_DEPTH, PX } from "../src/game/constants.ts";
import { depthRateMul, remainingSpawnDistance, spawnInterval } from "../src/game/spawning.ts";
import { createRun } from "../src/game/state.ts";

test("the last spawn clears the screen with half a screen to spare across sink speeds", () => {
  for (const target of [DARK_GAME_DEPTH, MAZE_DEPTH, 8500]) {
    for (const sink of [50, 80, 160]) {
      for (const dt of [1 / 120, 1 / 60, 1 / 20]) {
        let depth = Math.max(0, target - 1500);
        let travel = 0;
        while (depth < target) {
          if (remainingSpawnDistance(depth, target) > 0) travel = 0;
          depth += sink * depthRateMul(depth) * dt;
          travel += sink * PX * dt;
        }
        const clearance = travel - (H + 300);
        assert.ok(clearance >= H / 2);
        assert.ok(clearance < H / 2 + 3 * sink * PX * dt);
      }
    }
  }
});

test("fast dives still get regular spawn opportunities between the Abyssal Zone and the swarm", () => {
  const run = createRun({ weight: 5 });
  run.sink *= 1.6;
  run.depth = 4000;
  run.spawnT = 0.2;
  let attempts = 0;
  while (run.depth < MAZE_DEPTH) {
    run.depth += (run.sink * depthRateMul(run.depth)) / 60;
    const remaining = remainingSpawnDistance(run.depth, MAZE_DEPTH);
    if (remaining <= 0) break;
    run.spawnT -= 1 / 60;
    if (run.spawnT <= 0) {
      attempts++;
      run.spawnT = spawnInterval(run, remaining);
    }
  }
  assert.ok(attempts >= 8);
});

test("ordinary spawn timing stays unchanged away from events and at normal speed", () => {
  const run = createRun({});
  run.depth = 4000;
  const normal = 0.6 / (1.6 + run.depth / 2500);
  assert.equal(spawnInterval(run, remainingSpawnDistance(run.depth, MAZE_DEPTH)), normal);
  run.sink = 160;
  assert.equal(spawnInterval(run, H + 1), normal);
  assert.equal(remainingSpawnDistance(run.depth, undefined), Infinity);
});
