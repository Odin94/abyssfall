import { playSting, setDrone, stopStings, type Sting } from "../assets/audio.ts";
import { stopExtraEvents } from "../events/index.ts";
import { canvas } from "../platform/canvas.ts";
import { hit, input } from "../platform/input.ts";
import { LOG_AGAIN_BTN, LOG_TITLE_BTN } from "./layout.ts";
import { inRect } from "./math.ts";
import { game } from "./state.ts";
import type { EndingKind } from "./types.ts";

// How long each closing sequence runs before the dive log appears.
export const SEQUENCE: Record<EndingKind, number> = {
  octopus: 4.8,
  beast: 4.2,
  air: 5.2,
  ended: 0.8,
  win: 0,
};
// When each sequence plays its sound.
const STINGS: Partial<Record<EndingKind, { at: number; name: Sting }>> = {
  octopus: { at: 1.3, name: "ink" },
  beast: { at: 0.5, name: "beast" },
  air: { at: 0.05, name: "air" },
};
export const LOG_FADE = 0.6;
// Keys still held from the dive don't skip the closing scene straight away.
const SKIP_GRACE = 0.6;

export function sequenceOver() {
  const e = game.ending;
  return !e || e.t >= SEQUENCE[e.kind];
}

export function toTitle() {
  stopExtraEvents(game.run);
  stopStings();
  game.mode = "title";
  game.ending = null;
  setDrone(false);
  canvas.style.cursor = "default";
}

export function diveAgain() {
  stopStings();
  game.ending = null;
  setDrone(false);
  canvas.style.cursor = "default";
  game.mode = "intro";
  game.introT = 0;
  game.splashed = false;
}

export function updateEnding(dt: number) {
  const e = game.ending;
  if (!e) return;
  e.t += dt;
  const sting = STINGS[e.kind];
  if (sting && e.stings === 0 && e.t >= sting.at) {
    e.stings = 1;
    playSting(sting.name);
  }
  if (!sequenceOver()) {
    canvas.style.cursor = "default";
    const skip = hit("Escape") || hit("Enter") || hit("Space") || !!input.clickPos;
    if (e.t > SKIP_GRACE && skip) {
      e.t = SEQUENCE[e.kind];
      // A skipped scene doesn't play its sound late over the dive log.
      e.stings = 1;
    }
    return;
  }
  setDrone(game.mode === "dead");
  if (e.t - SEQUENCE[e.kind] < 0.3) return;
  // A practice run only offers the way back to the title, on the main button.
  const practice = !!game.run?.practice;
  const a = LOG_AGAIN_BTN;
  const b = LOG_TITLE_BTN;
  const overMain = inRect(input.mouse, a.x, a.y, a.w, a.h);
  const overTitle = !practice && inRect(input.mouse, b.x, b.y, b.w, b.h);
  canvas.style.cursor = overMain || overTitle ? "pointer" : "default";
  const main = hit("Enter") || inRect(input.clickPos, a.x, a.y, a.w, a.h);
  const title = hit("Escape") || (!practice && inRect(input.clickPos, b.x, b.y, b.w, b.h));
  if (title || (main && practice)) toTitle();
  else if (main) diveAgain();
}
