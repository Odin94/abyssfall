import { t } from "../i18n/index.ts";
import type { Maze, MazeJelly, Run } from "./types.ts";
import { H, MAZE_JELLY_MAX, MAZE_JELLY_MIN, MAZE_POSES, PLAYER_Y, W } from "./constants.ts";
import { ANIMAL_SHEETS } from "./animal-sheets.ts";
import { burst, pop } from "./effects.ts";
import { game } from "./state.ts";
import { laneGeom } from "./rules.ts";

const MAZE_ROW = 90;
const MAZE_ROWS = 40; // ~three and a half screens tall
const MAZE_GAP = 250;
// Where the channel splits in two around a block of jellies: first row and length.
const FORKS = [
  [10, 9],
  [26, 9],
];
const forkAt = (row: number) =>
  FORKS.find(([start, length]) => row >= start && row < start + length + 1);
export const MAZE_INSTRUCTIONS =
  "Steer through the channel. Touching a comb jelly increases disturbance.";

export function startMaze(run: Run) {
  run.inv = 0;
  run.hurt = 0;
  game.entities = game.entities.filter((e) => e.type === "pet");
  const { inset } = laneGeom(run.depth);
  run.maze = {
    row: 0,
    acc: MAZE_ROW,
    cx: Math.max(inset + 200, Math.min(W - inset - 200, run.x)),
    drift: 0,
    textT: 3.5,
    t: 0,
  };
  pop(W / 2, 300, t("A swarm of comb jellies! Find the channel — don’t touch them!"), "#e6c8ff");
}
export function updateMaze(run: Run, m: Maze, dt: number, scroll: number) {
  m.textT -= dt;
  m.t += dt;
  m.acc += scroll * dt;
  const { inset } = laneGeom(run.depth);
  const lo = inset + MAZE_GAP / 2 + 20;
  const hi = W - inset - MAZE_GAP / 2 - 20;
  while (m.acc >= MAZE_ROW && m.row < MAZE_ROWS) {
    m.acc -= MAZE_ROW;
    // Smooth, followable wander (steering can always keep up with ≤45 px per row).
    if (m.row > 1) {
      m.drift += (Math.random() - 0.5) * 40;
      // Ease toward the middle before and through a fork so both branches have room.
      if (FORKS.some(([start, length]) => m.row >= start - 4 && m.row < start + length + 1)) {
        m.drift += (W / 2 - m.cx) * 0.05;
      }
      m.drift = Math.max(-45, Math.min(45, m.drift));
      m.cx += m.drift;
      const forking = forkAt(m.row);
      const flo = forking ? Math.max(lo, inset + 340) : lo;
      const fhi = forking ? Math.min(hi, W - inset - 340) : hi;
      if (m.cx < flo) {
        m.cx = Math.min(flo, m.cx + 45);
        m.drift = Math.abs(m.drift);
      }
      if (m.cx > fhi) {
        m.cx = Math.max(fhi, m.cx - 45);
        m.drift = -Math.abs(m.drift);
      }
    }
    // A fork in the middle splits into two channels that rejoin: no dead ends.
    const fork = forkAt(m.row);
    const forkT = fork ? (m.row - fork[0]) / fork[1] : 0;
    const off = forkT > 0 && forkT < 1 ? 190 * Math.sin(Math.PI * forkT) : 0;
    const gaps = off > 0 ? [m.cx - off, m.cx + off] : [m.cx];
    const y = H + 80 - m.acc;
    for (let x = inset + 20; x <= W - inset - 20; x += 86) {
      const open = gaps.some((g) => Math.abs(x - g) < (off > 0 ? 115 : MAZE_GAP / 2));
      if (open) continue;
      const jx = x + (Math.random() - 0.5) * 14;
      // A swarm of every size, from young jellies to full-grown ones.
      const size = MAZE_JELLY_MIN + Math.random() * (MAZE_JELLY_MAX - MAZE_JELLY_MIN);
      game.entities.push({
        type: "mazeJelly",
        x: jx,
        y: y + (Math.random() - 0.5) * 14,
        t: m.t + (Math.floor(Math.random() * MAZE_POSES) * ANIMAL_SHEETS.comb.beat) / MAZE_POSES,
        sway: Math.random() * Math.PI * 2,
        size,
        rad: size * 0.31,
      });
    }
    m.row++;
  }
  if (m.row >= MAZE_ROWS && !game.entities.some((e) => e.type === "mazeJelly" && e.y > 330)) {
    run.maze = null;
    run.mazeDone = true;
    pop(W / 2, 300, t("You slipped through the swarm!"), "#9fffd0");
    burst(run.x, 380, "200,170,255", 30);
  }
}

export function touchesMazeJelly(jelly: MazeJelly, playerX: number) {
  const dy = jelly.y - PLAYER_Y;
  const reach = jelly.rad + 32;
  if (Math.abs(dy) >= reach) return false;
  const dx = jelly.x - playerX;
  return dx * dx + dy * dy < reach * reach;
}
