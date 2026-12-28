import { t } from "../i18n/index.ts";
import { playFinalVoice, playSfx, playVoice, stopVoice } from "../assets/audio.ts";
import { held, hit, input } from "../platform/input.ts";
import {
  CHALLENGE_AIR_LOSS,
  DARK_REACT_TIME,
  DARK_ROWS,
  H,
  PLAYER_Y,
  W,
  WALL,
} from "./constants.ts";
import {
  CUTEST_FACT,
  CUTEST_QUESTION,
  DARK_END_LINE,
  DARK_LANE_CALLS,
  DARK_LANE_VOICES,
  OCTO_SPEECH,
  OCTO_VOICE_LAST_PAGE,
  QUIZ_BANK,
  QUIZ_FACTS,
  RIDDLES,
} from "./content.ts";
import { burst, pop } from "./effects.ts";
import { quizRect } from "./layout.ts";
import { clamp01, inRect, lerp, shuffle } from "./math.ts";
import { laneGeom } from "./rules.ts";
import { damage, die, finishRun } from "./run-events.ts";
import { spawnPickup } from "./spawning.ts";
import { settings } from "./settings.ts";
import { game, getRun } from "./state.ts";
import type { Arrow, ChallengeDef, Quiz } from "./types.ts";

function makeOptions(q: string, correct: string, wrongs: string[], fact: string) {
  const opts = shuffle([correct, ...wrongs]);
  return { q, opts, c: opts.indexOf(correct), fact };
}

const SWIM_START = { x: W / 2, y: 735 };
const SWIM_SPEED = 2600;
const ANSWER_TIME = 0.9;
// How long the diver has to stay in an answer to choose it.
export const SWIM_DWELL = 1.2;

export function startQuiz() {
  const run = getRun();
  const seen = new Map(Object.entries(run.seenAnimals));
  const pool = QUIZ_BANK.filter(([src]) => src.startsWith("m") || seen.get(src) === "introduced");
  const animalQs = shuffle(pool.filter(([src]) => src[0] !== "m")).slice(0, 3);
  const depthQs = shuffle(pool.filter(([src]) => src[0] === "m"));
  const chosen = shuffle([...animalQs, ...depthQs.slice(0, 5 - animalQs.length)]);
  const questions = chosen.map(([src, q, c, w1, w2]) =>
    makeOptions(q, c, [w1, w2], QUIZ_FACTS[src] ?? ""),
  );
  questions.push(
    makeOptions(CUTEST_QUESTION, "Dumbo octopus", ["Gulper eel", "Hadal amphipod"], CUTEST_FACT),
  );
  run.quiz = {
    style: settings.quizStyle,
    stage: "speech",
    page: 0,
    qi: 0,
    questions,
    t: 0,
    picked: -1,
    pt: 0,
    diver: { ...SWIM_START, vx: 0, vy: 0, facing: 1 },
    dwell: [0, 0, 0],
  };
  game.entities = [];
  game.mode = "quiz";
  playFinalVoice();
}

function pickAnswer(q: Quiz, i: number) {
  const r = quizRect(i, q.style);
  q.picked = i;
  q.pt = 0;
  if (i === q.questions[q.qi].c) {
    if (q.style === "swim") {
      q.returnFrom = { x: q.diver.x, y: q.diver.y };
      q.diver.vx = 0;
      q.diver.vy = 0;
    }
    burst(r.x + r.w / 2, r.y + r.h / 2, "160,255,210", 30, 400);
    playSfx("dash");
  } else {
    game.shake = 0.6;
    playSfx("hit");
  }
}

function swim(q: Quiz, dt: number) {
  const d = q.diver;
  let ax = 0;
  let ay = 0;
  if (held("KeyA") || held("ArrowLeft")) ax -= 1;
  if (held("KeyD") || held("ArrowRight")) ax += 1;
  if (held("KeyW") || held("ArrowUp")) ay -= 1;
  if (held("KeyS") || held("ArrowDown")) ay += 1;
  if (ax) d.facing = ax;
  d.vx = (d.vx + ax * SWIM_SPEED * dt) * Math.pow(0.03, dt);
  d.vy = (d.vy + ay * SWIM_SPEED * dt) * Math.pow(0.03, dt);
  d.x = Math.max(WALL + 120, Math.min(W - WALL - 120, d.x + d.vx * dt));
  d.y = Math.max(640, Math.min(H - 50, d.y + d.vy * dt));
  for (let i = 0; i < 3; i++) {
    const r = quizRect(i, q.style);
    if (inRect(d, r.x, r.y, r.w, r.h)) {
      q.dwell[i] += dt;
      if (q.dwell[i] >= SWIM_DWELL) {
        pickAnswer(q, i);
        return;
      }
    } else {
      q.dwell[i] = Math.max(0, q.dwell[i] - dt * 2);
    }
  }
}

function proceed(q: Quiz) {
  return (input.touch || q.t > 0.4) && (hit("Enter") || hit("Space") || !!input.clickPos);
}

export function swimReturnProgress(q: Quiz) {
  return clamp01((q.pt - 0.1) / (ANSWER_TIME - 0.1));
}

function returnToCenter(q: Quiz) {
  const from = q.returnFrom;
  if (!from) return;
  const t = swimReturnProgress(q);
  const glide = t * t * (3 - 2 * t);
  const rise = 1 - (1 - glide) ** 2;
  const d = q.diver;
  if (t > 0) d.facing = Math.sign(SWIM_START.x - from.x) || d.facing;
  d.x = lerp(from.x, SWIM_START.x, glide);
  d.y = lerp(from.y, SWIM_START.y, rise);
}

export function updateQuiz(dt: number) {
  const run = getRun();
  const q = run.quiz;
  if (!q) return;
  q.t += dt;
  if (q.stage === "answer") {
    if (q.t > 0.8 && proceed(q)) die("were eaten by the giant octopus", "octopus");
    return;
  }
  if (q.stage === "speech") {
    if (proceed(q)) {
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
    returnToCenter(q);
    if (q.pt >= ANSWER_TIME) {
      if (q.picked !== cur.c) {
        q.stage = "answer";
        q.t = 0;
        return;
      }
      q.qi++;
      q.picked = -1;
      q.pt = 0;
      q.t = 0;
      q.dwell = [0, 0, 0];
      q.returnFrom = undefined;
      if (q.qi >= q.questions.length) {
        run.bonusXp += 500;
        game.mode = "win";
        game.ending = { kind: "win", t: 0, stings: 0 };
        finishRun();
      }
    }
    return;
  }
  if (q.style === "swim") {
    swim(q, dt);
    return;
  }
  if (!input.touch && q.t <= 0.4) return;
  for (let i = 0; i < 3; i++) {
    const r = quizRect(i, q.style);
    if (hit("Digit" + (i + 1)) || inRect(input.clickPos, r.x, r.y, r.w, r.h)) {
      pickAnswer(q, i);
      return;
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
    textAt: game.time,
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
    d.textAt = game.time;
    playVoice(DARK_LANE_VOICES[safe]);
    d.row++;
    d.t = 3.2;
  }
  if (
    d.row >= DARK_ROWS &&
    !game.entities.some((e) => e.type === "rock" && e.darkRock && e.y > 150)
  ) {
    // Long enough for the closing line to finish before the little light appears.
    d.endT = 5;
    d.text = DARK_END_LINE;
    d.textT = 5;
    d.textAt = game.time;
    playVoice("darkness_mini_end");
  }
}

const ARROW_KEYS: Arrow[] = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

// oxlint-disable-next-line no-unused-vars -- Retain the Rosebud challenge entry point for future use.
function startChallenge(def: ChallengeDef) {
  const run = getRun();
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
    run.hurt = 0;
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
