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
  touch: false,
};

const coarsePointer = window.matchMedia("(any-pointer: coarse)");
let usedTouch = false;
const updateTouch = () => {
  input.touch = usedTouch || coarsePointer.matches;
};
coarsePointer.addEventListener("change", updateTouch);
window.addEventListener(
  "pointerdown",
  (event) => {
    if (event.pointerType === "touch") {
      usedTouch = true;
      updateTouch();
    }
  },
  { capture: true },
);
updateTouch();

const touchKeys = new Map<number, string>();

export function holdTouch(pointerId: number, code: string) {
  input.pressed[code] = true;
  touchKeys.set(pointerId, code);
}

export function releaseTouch(pointerId: number) {
  touchKeys.delete(pointerId);
}

export function clearTouch() {
  touchKeys.clear();
}

window.addEventListener("blur", clearTouch);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearTouch();
});

export function held(code: string) {
  if (input.keys[code]) return true;
  for (const touchCode of touchKeys.values()) {
    if (touchCode === code) return true;
  }
  return false;
}

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLButtonElement && (e.code === "Enter" || e.code === "Space")) return;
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
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: ((e.clientX - rect.left) * scaleX - viewport.offX) / viewport.viewScale,
    y: ((e.clientY - rect.top) * scaleY - viewport.offY) / viewport.viewScale,
  };
}
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch") return;
  const p = toDesign(e);
  input.mouse.x = p.x;
  input.mouse.y = p.y;
});
canvas.addEventListener("pointerdown", (e) => {
  unlockAudio();
  const p = toDesign(e);
  if (e.pointerType !== "touch") {
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  }
  input.clickPos = p;
});
let cheatBuf = "";
window.addEventListener("keydown", (e) => {
  if (game.mode !== "title" || e.key.length !== 1) return;
  cheatBuf = (cheatBuf + e.key.toLowerCase()).slice(-7);
  if (cheatBuf.endsWith("jelly") && !game.confirmReset) {
    cheatBuf = "";
    game.eventMenu = !game.eventMenu;
  } else if (cheatBuf === "rosebud") {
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
