import { allowAudio, stopStings } from "../assets/audio.ts";
import { stopExtraEvents } from "../events/index.ts";
import { t } from "../i18n/index.ts";
import { canvas } from "../platform/canvas.ts";
import { BOTTOM, DARK_GAME_DEPTH, PLAYER_Y, W } from "./constants.ts";
import { MILESTONES } from "./content.ts";
import { pop } from "./effects.ts";
import { toTitle } from "./ending.ts";
import { startQuiz } from "./minigames.ts";
import { progression } from "./progression.ts";
import { markDone, SCHEDULE } from "./schedule.ts";
import { createRun, game } from "./state.ts";
import type { PracticeId, Run } from "./types.ts";
import { INK } from "../render/text.ts";

// Shortcuts from the title cheat menu straight into one event.
export const PRACTICE: { id: PracticeId; title: string; depth: number }[] = [
  ...SCHEDULE.map(({ id, title, depth }) => ({ id, title, depth })),
  { id: "quiz", title: "Final quiz", depth: BOTTOM },
];

const LEAD_IN = 15;
const CLEARED_PAUSE = 2.2;

export function startPractice(id: PracticeId) {
  stopExtraEvents(game.run);
  stopStings();
  allowAudio();
  const run = createRun(progression.meta.lv, progression.meta.best);
  run.practice = id;
  game.run = run;
  game.entities = [];
  game.particles = [];
  game.pops = [];
  game.eventMenu = false;
  game.ending = null;
  game.paused = false;
  canvas.style.cursor = "default";
  if (id === "quiz") {
    run.depth = BOTTOM;
    run.atBottom = true;
    run.msIndex = MILESTONES.length;
    startQuiz();
    return;
  }
  const entry = SCHEDULE.find((e) => e.id === id);
  if (!entry) return;
  run.depth = entry.depth - LEAD_IN;
  const next = MILESTONES.findIndex((m) => m.d > run.depth);
  run.msIndex = next < 0 ? MILESTONES.length : next;
  for (const e of SCHEDULE) if (e.id !== id) markDone(run, e.id);
  run.titanic = run.depth >= 3800;
  run.said5000 = id !== "maze" && run.depth >= 5000;
  run.said8000 = run.depth >= 8000;
  if (entry.depth > DARK_GAME_DEPTH) run.pet = { x: run.x, y: PLAYER_Y, angle: 0 };
  // Show the HUD right away instead of fading it in.
  run.age = 10;
  game.mode = "play";
}

function cleared(run: Run) {
  if (!run.practice || run.practice === "quiz") return false;
  const entry = SCHEDULE.find((e) => e.id === run.practice);
  return !!entry?.done(run) && !run.activeEvent && !run.dark && !run.maze;
}

// Once the practised event is cleared, waits a moment and returns to the title.
export function updatePractice(run: Run, dt: number) {
  if (run.practiceEndT < 0) {
    if (cleared(run)) {
      run.practiceEndT = CLEARED_PAUSE;
      pop(W / 2, 360, t("Event cleared"), INK.safe);
    }
    return;
  }
  run.practiceEndT -= dt;
  if (run.practiceEndT <= 0) {
    stopExtraEvents(run);
    toTitle();
  }
}
