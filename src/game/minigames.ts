import { t } from "../i18n/index.ts";
import { playFinalVoice, playSfx, playVoice, stopVoice } from "../assets/audio.ts";
import { hit, input } from "../platform/input.ts";
import { CHALLENGE_AIR_LOSS, DARK_REACT_TIME, DARK_ROWS, H, PLAYER_Y, W } from "./constants.ts";
import {
  DARK_LANE_CALLS,
  DARK_LANE_VOICES,
  OCTO_SPEECH,
  OCTO_VOICE_LAST_PAGE,
  QUIZ_BANK,
  RIDDLES,
} from "./content.ts";
import { burst, pop } from "./effects.ts";
import { quizRect } from "./layout.ts";
import { inRect, shuffle } from "./math.ts";
import { laneGeom } from "./rules.ts";
import { damage, die, finishRun } from "./run-events.ts";
import { spawnPickup } from "./spawning.ts";
import { game, getRun } from "./state.ts";
import type { Arrow, ChallengeDef } from "./types.ts";

function makeOptions(q: string, correct: string, wrongs: string[]) {
  const opts = shuffle([correct, ...wrongs]);
  return { q, opts, c: opts.indexOf(correct) };
}

export function startQuiz() {
  const run = getRun();
  const seen = run.seenAnimals;
  const pool = QUIZ_BANK.filter(([src]) => src.startsWith("m") || src in seen);
  const animalQs = shuffle(pool.filter(([src]) => src[0] !== "m")).slice(0, 3);
  const depthQs = shuffle(pool.filter(([src]) => src[0] === "m"));
  const chosen = shuffle([...animalQs, ...depthQs.slice(0, 5 - animalQs.length)]);
  const questions = chosen.map(([, q, c, w1, w2]) => makeOptions(q, c, [w1, w2]));
  questions.push(
    makeOptions("Which of these animals is the cutest?", "Dumbo octopus", [
      "Gulper eel",
      "Hadal amphipod",
    ]),
  );
  run.quiz = { stage: "speech", page: 0, qi: 0, questions, t: 0, picked: -1, pt: 0 };
  game.entities = [];
  game.mode = "quiz";
  playFinalVoice();
}

export function updateQuiz(dt: number) {
  const run = getRun();
  const q = run.quiz;
  if (!q) return;
  q.t += dt;
  if (q.stage !== "question") {
    if ((input.touch || q.t > 0.4) && (hit("Enter") || hit("Space") || input.clickPos)) {
      if (q.stage === "answer") {
        die("were eaten by the giant octopus");
        return;
      }
      q.page++;
      q.t = 0;
      if (q.page > OCTO_VOICE_LAST_PAGE) stopVoice();
      if (q.page >= OCTO_SPEECH.length) q.stage = "question";
    }
    return;
  }
  const cur = q.questions[q.qi];
  if (q.picked >= 0) {
    q.pt += dt;
    if (q.pt > 0.9) {
      if (q.picked !== cur.c) {
        q.stage = "answer";
        q.t = 0;
        return;
      }
      q.qi++;
      q.picked = -1;
      q.pt = 0;
      q.t = 0;
      if (q.qi >= q.questions.length) {
        run.bonusXp += 500;
        game.mode = "win";
        finishRun();
      }
    }
    return;
  }
  for (let i = 0; i < 3; i++) {
    const r = quizRect(i);
    if (
      (input.touch || q.t > 0.4) &&
      (hit("Digit" + (i + 1)) || inRect(input.clickPos, r.x, r.y, r.w, r.h))
    ) {
      q.picked = i;
      q.pt = 0;
      if (i === cur.c) {
        burst(r.x + r.w / 2, r.y + r.h / 2, "160,255,210", 30, 400);
        playSfx("dash");
      } else {
        game.shake = 0.6;
        playSfx("hit");
      }
    }
  }
}

export function startDarkGame() {
  const run = getRun();
  const d = {
    row: 0,
    t: 0.6,
    lastSafe: 2,
    text: "In this darkness, the voice will guide you.",
    textT: 3,
    endT: -1,
    intro: true,
    introMax: 20,
  };
  run.dark = d;
  // The minigame waits until the intro voice line has finished.
  playVoice("darkness_mini_start", () => {
    d.intro = false;
  });
}
export function updateDarkGame(dt: number) {
  const run = getRun();
  const d = run.dark;
  if (!d) return;
  if (d.intro) {
    d.introMax -= dt;
    d.textT = Math.max(d.textT, 0.6);
    if (d.introMax > 0) return;
    d.intro = false;
  }
  d.textT -= dt;
  if (d.endT >= 0) {
    d.endT -= dt;
    if (d.endT <= 0) {
      run.dark = null;
      run.darkDone = true;
      spawnPickup("pet");
      pop(W / 2, 330, t("A tiny light flickers below…"), "#ffe2a0");
    }
    return;
  }
  d.t -= dt;
  if (d.t <= 0 && d.row < DARK_ROWS) {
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
    playVoice(DARK_LANE_VOICES[safe]);
    d.row++;
    d.t = 3.2;
  }
  if (
    d.row >= DARK_ROWS &&
    !game.entities.some((e) => e.type === "rock" && e.darkRock && e.y > 150)
  ) {
    d.endT = 1.6;
    d.text = "You made it! Now… look for the little light.";
    d.textT = 3;
  }
}

const ARROW_KEYS: Arrow[] = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

// oxlint-disable-next-line no-unused-vars -- Retain the Rosebud challenge entry point for future use.
function startChallenge(def: ChallengeDef) {
  const run = getRun();
  game.entities = game.entities.filter((e) => e.type === "pearl" || e.type === "air");
  burst(W / 2, H / 2, "150,220,255", 30, 400);
  if (def.type === "boss") {
    run.boss = { title: def.title, t: 20, max: 20, x: W / 2, shotT: 1 };
    pop(W / 2, 250, t("{title} — survive!", { title: t(def.title) }), "#ffd070");
    return;
  }
  if (def.type === "riddle") {
    run.challenge = { def, t: 15, riddle: RIDDLES[Math.floor(Math.random() * RIDDLES.length)] };
  } else {
    const seq = Array.from({ length: 6 }, () => ARROW_KEYS[Math.floor(Math.random() * 4)]);
    run.challenge = { def, t: 8, seq, pos: 0 };
  }
  game.mode = "challenge";
}
function endChallenge(success: boolean) {
  const run = getRun();
  game.mode = "play";
  run.challenge = null;
  if (success) {
    run.air = run.maxAir;
    run.bonusXp += 60;
    pop(W / 2, 300, t("Challenge cleared! +60 XP and a full air refill"), "#9fffd0");
    burst(run.x, PLAYER_Y, "160,255,210", 30);
  } else {
    run.inv = 0;
    damage(CHALLENGE_AIR_LOSS, "failed a trial of the deep");
  }
}

export function updateChallenge(dt: number) {
  const run = getRun();
  const ch = run.challenge;
  if (!ch) return;
  ch.t -= dt;
  if ("riddle" in ch) {
    for (let i = 0; i < 3; i++) {
      if (hit("Digit" + (i + 1))) {
        endChallenge(i === ch.riddle.c);
        return;
      }
    }
  } else {
    for (const k of ARROW_KEYS) {
      if (hit(k)) {
        if (k === ch.seq[ch.pos]) {
          ch.pos++;
          burst(W / 2 - 300 + ch.pos * 100, 560, "255,220,120", 8);
          if (ch.pos >= ch.seq.length) {
            endChallenge(true);
            return;
          }
        } else {
          endChallenge(false);
          return;
        }
      }
    }
  }
  if (ch.t <= 0) {
    endChallenge(false);
  }
}
