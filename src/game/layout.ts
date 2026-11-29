import { BOAT_W, BOAT_X, JUMP_END, JUMP_START, W, WATERLINE } from "./constants.ts";
import { game } from "./state.ts";
import { META_DEFS } from "./progression.ts";
export const shopFx = META_DEFS.map(() => ({ hover: 0, pulse: 0, shake: 0 }));

export function shopRect(i: number) {
  return { x: W / 2 - 630 + (i % 3) * 430, y: 560 + Math.floor(i / 3) * 180, w: 400, h: 160 };
}
export function choiceRect(i: number) {
  return { x: W / 2 - 600 + i * 420, y: 330, w: 380, h: 400 };
}
export const DIVE_BTN = { x: W / 2 - 260, y: 935, w: 520, h: 100 };

export const RETURN_BTN = { x: W / 2 - 300, y: 590, w: 600, h: 92 };

export const RESET_BTN = { x: 40, y: 1000, w: 260, h: 56 };
export const RESET_YES = { x: W / 2 - 280, y: 600, w: 240, h: 80 };
export const RESET_NO = { x: W / 2 + 40, y: 600, w: 240, h: 80 };

export function quizRect(i: number) {
  return { x: W / 2 - 480, y: 690 + i * 110, w: 960, h: 92 };
}

export function boatBob() {
  return Math.sin(game.time * 1.2) * 6;
}
export function deckPos() {
  const bh = (BOAT_W * 627) / 1251;
  const top = WATERLINE - 0.82 * bh + boatBob();
  return { x: BOAT_X - BOAT_W / 2 + 0.33 * BOAT_W, y: top + 0.74 * bh };
}
export function introDiverX() {
  const d = deckPos();
  const t = Math.min(1, Math.max(0, (game.introT - JUMP_START) / (JUMP_END - JUMP_START)));
  return d.x - 260 * t;
}
