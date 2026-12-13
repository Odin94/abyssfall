import { BOAT_W, BOAT_X, JUMP_END, JUMP_START, W, WATERLINE } from "./constants.ts";
import { game } from "./state.ts";
import { META_DEFS } from "./progression.ts";
import type { QuizStyle } from "./types.ts";
export const shopFx = META_DEFS.map(() => ({ hover: 0, pulse: 0, shake: 0 }));

export function shopRect(i: number) {
  return { x: W / 2 - 630 + (i % 3) * 430, y: 560 + Math.floor(i / 3) * 180, w: 400, h: 160 };
}
export function choiceRect(i: number) {
  return { x: W / 2 - 600 + i * 420, y: 330, w: 380, h: 400 };
}
export const DIVE_BTN = { x: W / 2 - 260, y: 935, w: 520, h: 100 };

// Dive log, pause and title cheat menu buttons.
// The dive log places its button under its last line, so its y is set while drawing.
export const LOG_BTN = { x: 700, y: 900, w: 380, h: 68 };
export const PAUSE_RESUME_BTN = { x: W / 2 - 320, y: 600, w: 300, h: 84 };
export const PAUSE_END_BTN = { x: W / 2 + 20, y: 600, w: 300, h: 84 };
export function eventMenuRect(i: number) {
  return { x: W / 2 - 420, y: 270 + i * 88, w: 840, h: 72 };
}
export function quizStyleRect(i: number, rows: number) {
  return { x: W / 2 - 420 + i * 215, y: 300 + rows * 88 + 30, w: 195, h: 64 };
}

export const RESET_BTN = { x: 40, y: 1000, w: 260, h: 56 };
export const RESET_YES = { x: W / 2 - 280, y: 600, w: 240, h: 80 };
export const RESET_NO = { x: W / 2 + 40, y: 600, w: 240, h: 80 };

// Where each answer sits for each quiz style.
export function quizRect(i: number, style: QuizStyle = "pool") {
  const col = i - 1;
  switch (style) {
    case "swim":
      return { x: W / 2 + col * 600 - 280, y: 850, w: 560, h: 180 };
    default:
      return { x: W / 2 - 450, y: 690 + i * 96, w: 900, h: 80 };
  }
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
