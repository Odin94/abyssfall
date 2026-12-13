import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import {
  H,
  MAZE_DEPTH,
  MAZE_JELLY_MAX,
  MAZE_JELLY_MIN,
  MAZE_POSES,
  PLAYER_Y,
  W,
} from "../src/game/constants.ts";
import { ANIMAL_SHEETS } from "../src/game/animal-sheets.ts";
import { startMaze, touchesMazeJelly, updateMaze } from "../src/game/maze.ts";
import { createRun, game } from "../src/game/state.ts";

beforeEach(() => {
  game.entities = [];
});

test("the swarm leaves existing enemies and pickups in the water", () => {
  const run = createRun({});
  const body = { x: 700, y: 520, size: 90, t: 1, rad: 36 };
  game.entities.push(
    { ...body, type: "eel", dir: 1 },
    { ...body, type: "jelly", hue: "120,255,255" },
    { ...body, type: "rock", rot: 1 },
    { ...body, type: "air" },
  );
  const original = game.entities.slice();
  startMaze(run);
  assert.deepEqual(game.entities, original);
});

test("the maze generates both branches and stays active until the last jellies pass", (t) => {
  t.mock.method(Math, "random", () => 0.5);
  const run = createRun({});
  run.depth = MAZE_DEPTH;
  startMaze(run);
  const maze = run.maze;
  assert.ok(maze);
  updateMaze(run, maze, 0, 0);
  assert.equal(maze.row, 1);
  const firstRow = game.entities.filter((entity) => entity.type === "mazeJelly");
  assert.ok(firstRow.length > 0);
  assert.ok(firstRow.every(({ x }) => Math.abs(x - W / 2) >= 125));

  for (let i = 0; i < 13; i++) updateMaze(run, maze, 0.3, 300);
  const beforeFork = game.entities.length;
  updateMaze(run, maze, 0.3, 300);
  const fork = game.entities.slice(beforeFork);
  const xOffsets = fork.map(({ x }) => x - W / 2);
  assert.ok(xOffsets.some((x) => Math.abs(x) < 75));
  assert.ok(xOffsets.some((x) => x < -300));
  assert.ok(xOffsets.some((x) => x > 300));
  assert.ok(xOffsets.every((x) => Math.abs(x) < 75 || Math.abs(x) > 300));

  for (let i = 0; i < 25; i++) updateMaze(run, maze, 0.3, 300);
  assert.equal(maze.row, 40);
  assert.ok(game.entities.some(({ y }) => y > 330));
  assert.equal(run.mazeDone, false);
  for (const entity of game.entities) entity.y -= H;
  updateMaze(run, maze, 0, 0);
  assert.equal(run.maze, null);
  assert.equal(run.mazeDone, true);
});

test("maze collision keeps the original circular reach and strict edge", () => {
  const x = W / 2;
  const jelly = {
    type: "mazeJelly" as const,
    x: x + 40,
    y: PLAYER_Y + 40,
    rad: 26,
    size: 84,
    t: 0,
    sway: 0,
  };
  assert.ok(touchesMazeJelly(jelly, x));
  assert.equal(touchesMazeJelly({ ...jelly, x: x + 42, y: PLAYER_Y + 42 }, x), false);
  assert.equal(touchesMazeJelly({ ...jelly, x, y: PLAYER_Y + 58 }, x), false);
});

test("the swarm mixes jellies of every size, each touched at its own reach", () => {
  const run = createRun({});
  run.depth = MAZE_DEPTH;
  startMaze(run);
  const maze = run.maze;
  assert.ok(maze);
  for (let i = 0; i < 6; i++) updateMaze(run, maze, 0.3, 300);
  const jellies = game.entities.filter((entity) => entity.type === "mazeJelly");
  const sizes = jellies.map(({ size }) => size);
  assert.ok(sizes.every((size) => size >= MAZE_JELLY_MIN && size <= MAZE_JELLY_MAX));
  assert.ok(Math.max(...sizes) - Math.min(...sizes) > 20);
  assert.ok(jellies.every(({ size, rad }) => Math.abs(rad - size * 0.31) < 1e-9));
});

test("entering the comb jelly swarm clears existing invincibility", () => {
  const run = createRun({});
  run.depth = MAZE_DEPTH;
  run.inv = 0.3;
  startMaze(run);
  assert.equal(run.inv, 0);
});

test("the swarm beats in a few staggered poses, each jelly swaying on its own", () => {
  const run = createRun({});
  run.depth = MAZE_DEPTH;
  startMaze(run);
  const maze = run.maze;
  assert.ok(maze);
  for (let i = 0; i < 30; i++) {
    for (const entity of game.entities) entity.t += 0.37;
    updateMaze(run, maze, 0.37, 260);
  }
  const jellies = game.entities.filter((entity) => entity.type === "mazeJelly");
  assert.ok(jellies.length > 100);
  const { frames, beat } = ANIMAL_SHEETS.comb;
  const poses = new Set(
    jellies.map(({ t }) => Math.round((((t * frames) / beat) % frames) * 8) % (frames * 8)),
  );
  assert.ok(poses.size > MAZE_POSES / 2);
  assert.ok(poses.size <= MAZE_POSES);
  assert.ok(new Set(jellies.map((jelly) => jelly.sway)).size > jellies.length / 2);
});
