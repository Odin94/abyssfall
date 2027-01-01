import { clamp01 } from "./math.ts";
import { PLAYER_Y, W, WALL } from "./constants.ts";
import type { Entity, Run } from "./types.ts";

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
export function wallInset(depth: number, sideMargin = 0) {
  const approach = 90;
  const inset = -approach + (WALL + approach) * wallReveal(depth) + wallSqueeze.px;
  // Only extend the approach. Once inside the playfield, walls must match collision bounds.
  return inset < 0 ? inset * (1 + sideMargin / approach) : inset;
}

export function entityLightFade(e: Entity, run: Run) {
  const deep = clamp01((run.depth - 400) / 1000);
  if (deep === 0 || e.type === "boltLight" || e.type === "pet" || e.type === "anchor") return 1;
  const reach = effLight(run) * 0.45;
  const floor = e.type === "mazeJelly" ? 0.75 : e.type === "jelly" ? 0.12 : 0;
  const dx = e.x - run.x;
  const dy = e.y - PLAYER_Y;
  const limit = reach + 160 * (1 - floor);
  // Beyond this distance the entity is already at its minimum brightness.
  const near =
    Math.abs(dx) >= limit || Math.abs(dy) >= limit
      ? floor
      : clamp01(1 - (Math.hypot(dx, dy) - reach) / 160);
  return 1 - deep * (1 - Math.max(floor, near));
}
