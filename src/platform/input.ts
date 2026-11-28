import { canvas, viewport } from "./canvas.ts";
import { game } from "../game/state.ts";
import { progression, saveMeta } from "../game/progression.ts";
import { unlockAudio } from "../assets/audio.ts";
import type { Point } from "../game/types.ts";
export const input = {
  keys: {} as Record<string, boolean>,
  pressed: {} as Record<string, boolean>,
  mouse: { x: -9999, y: -9999 },
  clickPos: null as Point | null,
  skipToQuiz: false,
};

window.addEventListener("keydown", (e) => {
  unlockAudio();
  if (!input.keys[e.code]) {
    input.pressed[e.code] = true;
  }
  input.keys[e.code] = true;
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
  }
});
window.addEventListener("keyup", (e) => {
  input.keys[e.code] = false;
});
function toDesign(e: PointerEvent) {
  const rect = canvas.getBoundingClientRect();
  const dpr = canvas.width / rect.width;
  return {
    x: ((e.clientX - rect.left) * dpr - viewport.offX) / viewport.viewScale,
    y: ((e.clientY - rect.top) * dpr - viewport.offY) / viewport.viewScale,
  };
}
canvas.addEventListener("pointermove", (e) => {
  const p = toDesign(e);
  input.mouse.x = p.x;
  input.mouse.y = p.y;
});
canvas.addEventListener("pointerdown", (e) => {
  unlockAudio();
  const p = toDesign(e);
  input.mouse.x = p.x;
  input.mouse.y = p.y;
  input.clickPos = p;
});
let cheatBuf = "";
window.addEventListener("keydown", (e) => {
  if (game.mode !== "title" || e.key.length !== 1) return;
  cheatBuf = (cheatBuf + e.key.toLowerCase()).slice(-7);
  if (cheatBuf === "rosebud") {
    cheatBuf = "";
    progression.meta.xp += 5000;
    saveMeta();
  } else if (cheatBuf === "octopus") {
    cheatBuf = "";
    input.skipToQuiz = true;
  }
});

export function hit(code: string) {
  return input.pressed[code] === true;
}
