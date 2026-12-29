import type { playVoice } from "../assets/audio.ts";
import { t } from "../i18n/index.ts";
import { DARK_REACT_TIME, DARK_ROWS, H, PLAYER_Y, W } from "./constants.ts";
import {
  DARK_END_LINE,
  DARK_INTRO_LINE,
  DARK_LANE_CALLS,
  DARK_LANE_VOICES,
  DARK_MISS_LINE,
} from "./content.ts";
import { pop } from "./effects.ts";
import { laneGeom } from "./rules.ts";
import { spawnPickup } from "./spawning.ts";
import { game, getRun } from "./state.ts";
import type { DarkGame } from "./types.ts";

type Speak = typeof playVoice;

function dialogue(
  d: DarkGame,
  speak: Speak,
  voice: "darkness_mini_start" | "failed_instruction" | "darkness_mini_end",
  text: string,
  seconds: number,
) {
  d.text = text;
  d.textAt = game.time;
  d.textT = seconds;
  d.t = seconds;
  // Leave time to read without sound, and bound the wait for stalled playback.
  d.voiceWait = seconds + 2;
  speak(voice, () => {
    d.voiceWait = 0;
  });
}

export function startDarkGame(speak: Speak) {
  const run = getRun();
  run.dark = {
    row: 0,
    t: 0,
    lastSafe: 2,
    text: "",
    textT: 0,
    textAt: game.time,
    closing: false,
    voiceWait: 0,
  };
  dialogue(run.dark, speak, "darkness_mini_start", DARK_INTRO_LINE, 5);
}

export function missedDarkLane(d: DarkGame, speak: Speak) {
  if (!d.row || d.closing) return;
  dialogue(d, speak, "failed_instruction", DARK_MISS_LINE, 2.4);
}

export function updateDarkGame(dt: number, speak: Speak, stopVoice: () => void) {
  const run = getRun();
  const d = run.dark;
  if (!d) return;
  if (d.voiceWait > 0 && d.voiceWait <= dt) stopVoice();
  d.voiceWait = Math.max(0, d.voiceWait - dt);
  d.textT = Math.max(d.voiceWait > 0 ? 0.5 : 0, d.textT - dt);
  d.t -= dt;
  if (d.t > 0 || d.voiceWait > 0) return;
  if (d.closing) {
    run.dark = null;
    run.darkDone = true;
    spawnPickup("pet");
    if (!run.practice) pop(W / 2, 330, t("A tiny light flickers below…"), "#ffe2a0");
    return;
  }
  if (d.row < DARK_ROWS) {
    let safe;
    do {
      safe = Math.floor(Math.random() * 5);
    } while (safe === d.lastSafe && Math.random() < 0.8);
    const { inset, lw } = laneGeom(run.depth);
    // Dark rocks rise at a fixed speed so the reaction time (~2.7 s) is the same at any sink speed.
    const y = H + 120;
    const vy = (y - PLAYER_Y) / DARK_REACT_TIME;
    for (let i = 0; i < 5; i++) {
      if (i === safe) continue;
      const size = lw * 1.25;
      game.entities.push({
        type: "rock",
        darkRock: true,
        vy,
        x: inset + lw * (i + 0.5),
        y,
        t: 0,
        size,
        rad: size * 0.38,
        rot: Math.random() * 6,
      });
    }
    let call = DARK_LANE_CALLS[safe];
    if (safe === 2 && d.lastSafe === 2) call = "Stay in the center!";
    d.lastSafe = safe;
    d.text = call;
    d.textT = 2.6;
    d.textAt = game.time;
    speak(DARK_LANE_VOICES[safe]);
    d.row++;
    d.t = 3.2;
  } else if (!game.entities.some((e) => e.type === "rock" && e.darkRock && e.y > 150)) {
    d.closing = true;
    dialogue(d, speak, "darkness_mini_end", DARK_END_LINE, 5);
  }
}
