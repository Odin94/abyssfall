import { t } from "../i18n/index.ts";
import { playSfx, playVoice, silenceAudio } from "../assets/audio.ts";
import { wakeBeast } from "./beast.ts";
import { PLAYER_Y, W } from "./constants.ts";
import { POWERS, TITANIC_POWERS } from "./content.ts";
import { missedDarkLane } from "./darkness.ts";
import { burst, pop } from "./effects.ts";
import { progression, saveMeta } from "./progression.ts";
import { game, getRun } from "./state.ts";
import type { EndingKind, Power } from "./types.ts";

export function damage(amount: number, cause: string, seen = true) {
  const run = getRun();
  if (run.inv > 0) {
    return;
  }
  if (run.dark) {
    missedDarkLane(run.dark, playVoice);
  } else {
    playVoice(seen ? "hit_light" : "hit_dark");
  }
  const loss = Math.round(amount * run.hitMul);
  run.air -= loss;
  run.inv = 1.5;
  run.hurt = 1.5;
  game.flash = 0.4;
  game.shake = 0.4;
  playSfx("hit");
  burst(run.x, PLAYER_Y, "255,90,90", 20);
  burst(run.x, 360, "210,240,255", 16, 260);
  pop(run.x, 320, t("{amount} air", { amount: -loss }), "#ff8080");
  if (run.air <= 0) {
    run.air = 0;
    die(cause);
  }
}
export function disturb(amount: number) {
  const run = getRun();
  if (run.beast) {
    return 0;
  }
  const before = run.dist;
  run.dist = Math.min(100, run.dist + amount * run.distMul);
  if (!run.saidFirstDist && run.dist > before) {
    run.saidFirstDist = true;
    playVoice("disturbance");
  }
  if (!run.said50 && before < 50 && run.dist >= 50) {
    run.said50 = true;
    playVoice("50_disturbance");
  }
  if (run.dist >= 100) {
    playVoice("100_disturbance");
    run.beast = wakeBeast(run.depth);
    pop(W / 2, 300, t("SOMETHING BELOW HAS WOKEN"), "#ff5050");
    game.shake = 1;
  }
  return run.dist - before;
}

export function die(cause: string, kind: Exclude<EndingKind, "win"> = "air") {
  const run = getRun();
  game.mode = "dead";
  game.paused = false;
  run.cause = cause;
  game.ending = { kind, t: 0, stings: 0 };
  silenceAudio();
  finishRun();
}
export function finishRun() {
  const run = getRun();
  game.lastXp = Math.floor(run.timeXp) + run.bonusXp;
  // Practice runs from the title cheat menu leave progress untouched.
  if (run.practice) return;
  progression.meta.xp += game.lastXp;
  progression.meta.best = Math.max(progression.meta.best, Math.floor(run.depth));
  progression.meta.dives = (progression.meta.dives ?? 0) + 1;
  saveMeta();
}

export function openChoice() {
  const run = getRun();
  const pool = POWERS.slice();
  if (run.titanic) {
    pool.push(...TITANIC_POWERS, ...TITANIC_POWERS);
  }
  const picks: Power[] = [];
  while (picks.length < 3 && pool.length) {
    const p = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    if (!picks.some((q) => q.id === p.id || (p.offerGroup && q.offerGroup === p.offerGroup))) {
      picks.push(p);
    }
  }
  run.choices = picks;
  run.choiceFx = { t: 0, picked: -1, pt: 0, hover: picks.map(() => 0) };
  game.mode = "choice";
  game.shake = 0.25;
}
