import { W, WALL } from "./constants.ts";
import type { Run } from "./types.ts";

export function laneGeom(depth: number) {
  const inset = Math.max(0, wallInset(depth));
  const lw = (W - 2 * inset) / 5;
  return { inset, lw };
}

// Light upgrades only matter once the anglerfish lends its lamp.
export function effLight(run: Run) {
  if (run.dark) return 85;
  // Once bonded, every point of headlamp upgrade counts double, plus a bonus.
  return run.pet ? 160 + (run.light - 120) * 2 : 120;
}

// Extra closing-in of both walls, set by events such as the trench quake.
export const wallSqueeze = { px: 0 };

// Trench walls emerge from open sea between these depths
const WALL_FROM = 150;
const WALL_TO = 290;
export function wallReveal(depth: number) {
  const t = Math.min(1, Math.max(0, (depth - WALL_FROM) / (WALL_TO - WALL_FROM)));
  return t * t * (3 - 2 * t);
}
export function wallInset(depth: number) {
  return -90 + (WALL + 90) * wallReveal(depth) + wallSqueeze.px;
}
