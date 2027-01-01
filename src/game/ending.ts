import { playSting, setDrone, stopStings, stopVoice, type Sting } from "../assets/audio.ts";
import { stopExtraEvents } from "../events/index.ts";
import { canvas } from "../platform/canvas.ts";
import { hit, input } from "../platform/input.ts";
import { LOG_BTN } from "./layout.ts";
import { inRect } from "./math.ts";
import { game } from "./state.ts";
import type { EndingKind } from "./types.ts";

// How long each closing sequence runs before the dive log appears.
export const SEQUENCE: Record<EndingKind, number> = {
  octopus: 3.6,
  beast: 2.8,
  air: 3,
  ended: 0.6,
  win: 0,
};
// When each sequence plays its sound.
const STINGS: Partial<Record<EndingKind, { at: number; name: Sting }>> = {
  octopus: { at: 0.8, name: "ink" },
  beast: { at: 0.45, name: "beast" },
  air: { at: 0.05, name: "air" },
};
export const LOG_FADE = 0.4;
// Keys still held from the dive don't skip the closing scene straight away.
const SKIP_GRACE = 0.4;

export function sequenceOver() {
  const e = game.ending;
  return !e || e.t >= SEQUENCE[e.kind];
}

export function toTitle() {
  stopExtraEvents(game.run);
  stopStings();
  stopVoice();
  game.mode = "title";
  game.ending = null;
  setDrone(false);
  canvas.style.cursor = "default";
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
  const r = LOG_BTN;
  const over = inRect(input.mouse, r.x, r.y, r.w, r.h);
  canvas.style.cursor = over ? "pointer" : "default";
  if (hit("Enter") || hit("Escape") || hit("Space") || inRect(input.clickPos, r.x, r.y, r.w, r.h)) {
    toTitle();
  }
}
