import assert from "node:assert/strict";
import test from "node:test";
import { PLAYER_Y, W } from "../src/game/constants.ts";
import { MILESTONES } from "../src/game/content.ts";
import { updateSightings } from "../src/game/sightings.ts";
import { createRun } from "../src/game/state.ts";
import type { Entity, Run } from "../src/game/types.ts";

const ready = () => true;
const body = { x: W / 2, y: PLAYER_Y + 120, size: 100, rad: 36, t: 0 };
const jelly: Entity = { ...body, type: "jelly", hue: "120,255,255" };
const eel: Entity = { ...body, type: "eel", dir: 1 };

test("cards wait for a visible animal and use current lighting, even before rendering", () => {
  const run = createRun({});
  run.depth = 2000;
  for (const animal of [jelly, eel]) {
    updateSightings(run, [{ ...animal, x: run.x + 450, lightFade: 1 }], ready);
    updateSightings(run, [animal], () => false);
  }
  assert.deepEqual(run.seenAnimals, {});
  updateSightings(run, [{ ...eel, lightFade: 0 }], ready);
  assert.equal(run.fact?.id, "eel");
});

test("animals offscreen, behind walls or already removed do not count", () => {
  const run = createRun({});
  run.depth = 350;
  updateSightings(
    run,
    [
      { ...eel, x: 90 },
      { ...jelly, y: -10 },
      { ...eel, dead: true },
    ],
    ready,
  );
  assert.deepEqual(run.seenAnimals, {});
  assert.equal(run.fact, null);
});

test("a missed card waits for another encounter and never replaces an active card", () => {
  const run = createRun({});
  updateSightings(run, [jelly, eel], ready);
  assert.deepEqual(run.seenAnimals, { comb: "introduced", eel: "seen" });
  run.age = 6;
  updateSightings(run, [eel], ready);
  assert.equal(run.fact?.id, "comb");
  run.age = 7;
  updateSightings(run, [], ready);
  assert.equal(run.fact, null);
  run.age = 10;
  updateSightings(run, [jelly, eel], ready);
  assert.deepEqual(run.fact, { id: "eel", t0: 10, until: 17 });
});

test("events and narration never interrupt or restart the seven-second reading time", () => {
  const interruptions: Partial<Run>[] = [
    { narration: { m: MILESTONES[0], t: 3 } },
    { activeEvent: "trench-quake" },
    { maze: { row: 3, acc: 1, cx: 500, drift: 0, textT: 2, t: 1.5 } },
  ];
  for (const interruption of interruptions) {
    const run = createRun({});
    updateSightings(run, [eel], ready);
    const during = { ...run, ...interruption, age: 3 };
    updateSightings(during, [jelly], ready);
    assert.deepEqual(during.fact, { id: "eel", t0: 0, until: 7 });
    const resumed = { ...run, fact: during.fact, age: 5 };
    updateSightings(resumed, [], ready);
    assert.equal(resumed.fact, run.fact);
    resumed.age = 7;
    updateSightings(resumed, [], ready);
    assert.equal(resumed.fact, null);
    updateSightings(resumed, [jelly], ready);
    assert.equal(resumed.seenAnimals.comb, "introduced");
  }
});

test("a first encounter in the swarm introduces comb jellies exactly once", () => {
  const run = createRun({});
  updateSightings(run, [{ ...body, type: "mazeJelly", sway: 0 }], ready);
  assert.equal(run.fact?.id, "comb");
  run.age = 8;
  updateSightings(run, [jelly], ready);
  assert.equal(run.fact, null);
});
