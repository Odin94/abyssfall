import assert from "node:assert/strict";
import test from "node:test";
import { advanceBeast, beastGap, wakeBeast } from "../src/game/beast.ts";
import { BOTTOM } from "../src/game/constants.ts";

test("the creature starts at the seafloor and rising and sinking both close the gap", () => {
  const diverDepth = 5000;
  const beast = wakeBeast(diverDepth);
  assert.equal(beast.depth, BOTTOM);
  assert.equal(beastGap(beast, diverDepth), BOTTOM - diverDepth);

  assert.equal(advanceBeast(beast, diverDepth + 10, 0.05), false);
  assert.ok(beast.depth < BOTTOM);
  assert.equal(beastGap(beast, diverDepth + 10), beast.depth - diverDepth - 10);
});

test("reaching the seafloor catches the diver immediately", () => {
  const beast = wakeBeast(BOTTOM - 10);
  assert.equal(beastGap(beast, BOTTOM - 10), 10);
  assert.equal(advanceBeast(beast, BOTTOM - 9, 0.01), false);
  assert.equal(advanceBeast(beast, BOTTOM, 0), true);
  assert.equal(beastGap(beast, BOTTOM), 0);
  assert.equal(advanceBeast(wakeBeast(BOTTOM), BOTTOM, 0), true);
});
