import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { DARK_ROWS } from "../src/game/constants.ts";
import { DARK_END_LINE, DARK_INTRO_LINE, DARK_MISS_LINE } from "../src/game/content.ts";
import { missedDarkLane, startDarkGame, updateDarkGame } from "../src/game/darkness.ts";
import { createRun, game, getRun } from "../src/game/state.ts";

beforeEach(() => {
  game.run = createRun({});
  game.entities = [];
  game.pops = [];
});

function unexpectedStop() {
  assert.fail("stopped a line before its timeout");
}

function silent(_name: string, done?: () => void) {
  done?.();
}

test("the intro remains readable without audio and the first cue follows it", () => {
  startDarkGame(silent);
  const dark = getRun().dark!;
  updateDarkGame(3, silent, unexpectedStop);
  assert.equal(dark.text, DARK_INTRO_LINE);
  assert.equal(dark.row, 0);
  updateDarkGame(2, silent, unexpectedStop);
  assert.equal(dark.row, 1);
});

test("a missed lane holds the next row until the reaction finishes", () => {
  startDarkGame(silent);
  const dark = getRun().dark!;
  updateDarkGame(5, silent, unexpectedStop);
  updateDarkGame(2.1, silent, unexpectedStop);
  let finish: (() => void) | undefined;
  missedDarkLane(dark, (name, done) => {
    assert.equal(name, "failed_instruction");
    finish = done;
  });
  updateDarkGame(2.5, silent, unexpectedStop);
  assert.equal(dark.row, 1);
  assert.equal(dark.text, DARK_MISS_LINE);
  assert.ok(dark.textT > 0);
  assert.ok(finish);
  finish();
  updateDarkGame(0.01, silent, unexpectedStop);
  assert.equal(dark.row, 2);
});

test("a final miss gets its full caption before the closing line, even with stalled audio", () => {
  startDarkGame(silent);
  const run = getRun();
  const dark = run.dark!;
  dark.row = DARK_ROWS;
  missedDarkLane(dark, () => {});
  updateDarkGame(1.4, silent, unexpectedStop);
  assert.equal(dark.text, DARK_MISS_LINE);
  let stopped = false;
  updateDarkGame(3.1, silent, () => {
    stopped = true;
  });
  assert.equal(stopped, true);
  assert.equal(dark.text, DARK_END_LINE);
  updateDarkGame(4.9, silent, unexpectedStop);
  assert.equal(run.darkDone, false);
  updateDarkGame(0.2, silent, unexpectedStop);
  assert.equal(run.darkDone, true);
  assert.equal(game.entities.filter((e) => e.type === "pet").length, 1);
});
