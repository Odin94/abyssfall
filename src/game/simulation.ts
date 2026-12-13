import { allowAudio, playSfx, playVoice, setAudioPaused, setDrone } from "../assets/audio.ts";
import { settleExtraEvents, stopExtraEvents } from "../events/index.ts";
import { t } from "../i18n/index.ts";
import { canvas } from "../platform/canvas.ts";
import { hit, input } from "../platform/input.ts";
import { BOTTOM, INTRO_END, JUMP_END, W, WATERLINE } from "./constants.ts";
import { MILESTONES } from "./content.ts";
import { driftWorld, updatePlay } from "./dive.ts";
import { burst, pop } from "./effects.ts";
import { toTitle, updateEnding } from "./ending.ts";
import {
  DIVE_BTN,
  PAUSE_END_BTN,
  PAUSE_RESUME_BTN,
  RESET_BTN,
  RESET_NO,
  RESET_YES,
  choiceRect,
  eventMenuRect,
  quizStyleRect,
  introDiverX,
  shopFx,
  shopRect,
} from "./layout.ts";
import { inRect, retain } from "./math.ts";
import { startQuiz, updateChallenge, updateQuiz } from "./minigames.ts";
import { META_DEFS, lvl, metaCost, progression, saveMeta } from "./progression.ts";
import { createRun, game, getRun } from "./state.ts";
import { PRACTICE, startPractice, updatePractice } from "./practice.ts";
import { QUIZ_STYLES, setQuizStyle } from "./settings.ts";
import { die } from "./run-events.ts";
import { captionShowing } from "./captions.ts";
import type { Mode } from "./types.ts";

function newRun() {
  stopExtraEvents(game.run);
  allowAudio();
  game.run = createRun(progression.meta.lv, progression.meta.best);
  game.entities = [];
  game.particles = [];
  game.pops = [];
  game.ending = null;
  game.mode = "play";
}

// Esc pauses at any point of a dive.
const PAUSABLE: Mode[] = ["intro", "play", "choice", "challenge", "quiz"];

export function setPaused(on: boolean) {
  game.paused = on;
  setAudioPaused(on);
  canvas.style.cursor = "default";
}

// Ends the dive where it is, exactly as if the diver had died at this depth.
export function endDive() {
  setPaused(false);
  if (!game.run || game.mode === "intro") {
    toTitle();
    return;
  }
  die("ended the dive", "ended");
}

function clearInput() {
  for (const k in input.pressed) {
    delete input.pressed[k];
  }
  input.clickPos = null;
  input.skipToQuiz = false;
}

function updatePause() {
  const r = PAUSE_RESUME_BTN;
  const e = PAUSE_END_BTN;
  const over = inRect(input.mouse, r.x, r.y, r.w, r.h) || inRect(input.mouse, e.x, e.y, e.w, e.h);
  canvas.style.cursor = over ? "pointer" : "default";
  if (hit("Escape") || inRect(input.clickPos, r.x, r.y, r.w, r.h)) setPaused(false);
  else if (inRect(input.clickPos, e.x, e.y, e.w, e.h)) endDive();
}

function updateEventMenu() {
  let over = false;
  for (let i = 0; i < PRACTICE.length; i++) {
    const r = eventMenuRect(i);
    over ||= inRect(input.mouse, r.x, r.y, r.w, r.h);
    if (inRect(input.clickPos, r.x, r.y, r.w, r.h)) {
      startPractice(PRACTICE[i].id);
      return;
    }
  }
  for (let i = 0; i < QUIZ_STYLES.length; i++) {
    const r = quizStyleRect(i, PRACTICE.length);
    over ||= inRect(input.mouse, r.x, r.y, r.w, r.h);
    if (inRect(input.clickPos, r.x, r.y, r.w, r.h)) setQuizStyle(QUIZ_STYLES[i]);
  }
  canvas.style.cursor = over ? "pointer" : "default";
  if (hit("Escape")) game.eventMenu = false;
}

export function update(dt: number) {
  if (game.paused) {
    updatePause();
    clearInput();
    return;
  }
  if (hit("Escape") && PAUSABLE.includes(game.mode)) {
    setPaused(true);
    clearInput();
    return;
  }
  if (game.mode !== "dead") setDrone(false);
  game.time += dt;
  game.flash = Math.max(0, game.flash - dt);
  game.shake = Math.max(0, game.shake - dt);
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt;
  }
  retain(game.particles, (p) => p.life > 0);
  for (const p of game.pops) {
    p.t += dt / 1.4;
  }
  retain(game.pops, (p) => p.t < 1);

  if (game.mode === "title" && game.confirmReset) {
    const overY = inRect(input.mouse, RESET_YES.x, RESET_YES.y, RESET_YES.w, RESET_YES.h);
    const overN = inRect(input.mouse, RESET_NO.x, RESET_NO.y, RESET_NO.w, RESET_NO.h);
    canvas.style.cursor = overY || overN ? "pointer" : "default";
    if (inRect(input.clickPos, RESET_YES.x, RESET_YES.y, RESET_YES.w, RESET_YES.h)) {
      progression.meta = { xp: 0, best: 0, lv: {} };
      saveMeta();
      game.confirmReset = false;
      pop(W / 2, 300, t("Progress reset"), "#ff8090");
      playSfx("hit");
    } else if (
      hit("Escape") ||
      inRect(input.clickPos, RESET_NO.x, RESET_NO.y, RESET_NO.w, RESET_NO.h)
    ) {
      game.confirmReset = false;
    }
  } else if (game.mode === "title" && input.skipToQuiz) {
    newRun();
    const run = getRun();
    run.depth = BOTTOM;
    run.atBottom = true;
    run.msIndex = MILESTONES.length;
    canvas.style.cursor = "default";
    startQuiz();
  } else if (game.mode === "title" && game.eventMenu) {
    updateEventMenu();
  } else if (game.mode === "title") {
    let anyHover = false;
    for (let i = 0; i < META_DEFS.length; i++) {
      const fx = shopFx[i];
      const r = shopRect(i);
      const over = inRect(input.mouse, r.x, r.y, r.w, r.h);
      anyHover = anyHover || over;
      fx.hover += ((over ? 1 : 0) - fx.hover) * Math.min(1, dt * 14);
      fx.pulse = Math.max(0, fx.pulse - dt * 1.8);
      fx.shake = Math.max(0, fx.shake - dt * 3);
      if (hit("Digit" + (i + 1)) || inRect(input.clickPos, r.x, r.y, r.w, r.h)) {
        const d = META_DEFS[i];
        if (lvl(d.id) < d.max && progression.meta.xp >= metaCost(d.id)) {
          progression.meta.xp -= metaCost(d.id);
          progression.meta.lv[d.id] = lvl(d.id) + 1;
          saveMeta();
          fx.pulse = 1;
          const cx = r.x + r.w / 2;
          const cy = r.y + r.h / 2;
          burst(cx, cy, "255,220,120", 30, 600);
          burst(cx, cy, "120,240,255", 20, 400);
          pop(
            cx,
            r.y,
            t("{name} reached level {level}!", { name: t(d.name), level: lvl(d.id) }),
            "#ffe08a",
          );
          playSfx("dash");
        } else {
          fx.shake = 1;
          playSfx("hit");
        }
      }
    }
    const overReset = inRect(input.mouse, RESET_BTN.x, RESET_BTN.y, RESET_BTN.w, RESET_BTN.h);
    anyHover = anyHover || overReset;
    if (inRect(input.clickPos, RESET_BTN.x, RESET_BTN.y, RESET_BTN.w, RESET_BTN.h)) {
      game.confirmReset = true;
      input.clickPos = null;
    }
    const overDive = inRect(input.mouse, DIVE_BTN.x, DIVE_BTN.y, DIVE_BTN.w, DIVE_BTN.h);
    game.diveHover += ((overDive ? 1 : 0) - game.diveHover) * Math.min(1, dt * 14);
    canvas.style.cursor = anyHover || overDive ? "pointer" : "default";
    if (
      hit("Enter") ||
      hit("Space") ||
      inRect(input.clickPos, DIVE_BTN.x, DIVE_BTN.y, DIVE_BTN.w, DIVE_BTN.h)
    ) {
      canvas.style.cursor = "default";
      game.mode = "intro";
      game.introT = 0;
      game.splashed = false;
    }
  } else if (game.mode === "intro") {
    game.introT += dt;
    if (!game.splashed && game.introT >= JUMP_END) {
      game.splashed = true;
      playSfx("dash");
      setTimeout(() => playVoice("start_playthrough"), 1500);
      burst(introDiverX(), WATERLINE, "220,240,255", 30, 380);
      game.shake = 0.3;
    }
    if (game.introT >= INTRO_END) {
      const x = introDiverX();
      newRun();
      getRun().x = x;
    }
  } else if (game.mode === "play") {
    updatePlay(dt);
    if (game.mode === "play") updatePractice(getRun(), dt);
  } else if (game.mode === "choice") {
    const run = getRun();
    const c = run.choiceFx;
    if (!c) return;
    c.t += dt;
    let anyHover = false;
    for (let i = 0; i < run.choices.length; i++) {
      const r = choiceRect(i);
      const over = c.picked < 0 && inRect(input.mouse, r.x, r.y, r.w, r.h);
      anyHover = anyHover || over;
      c.hover[i] += ((over ? 1 : 0) - c.hover[i]) * Math.min(1, dt * 14);
      if (
        c.picked < 0 &&
        (input.touch || c.t > 0.35) &&
        (hit("Digit" + (i + 1)) || inRect(input.clickPos, r.x, r.y, r.w, r.h))
      ) {
        c.picked = i;
        const p = run.choices[i];
        p.apply(run);
        if (["tank", "patch", "lantern"].includes(p.id)) playVoice("oxygen_upgrade");
        else if (p.id === "anchor") playVoice("weight_upgrade");
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        burst(cx, cy, "255,230,140", 40, 700);
        burst(cx, cy, "140,240,255", 30, 500);
        burst(cx, cy, "255,140,230", 20, 400);
        game.shake = 0.45;
        playSfx("dash");
      }
    }
    canvas.style.cursor = anyHover ? "pointer" : "default";
    if (c.picked >= 0) {
      c.pt += dt;
      if (c.pt > 0.85) {
        pop(W / 2, 330, t(run.choices[c.picked].name) + "!", "#ffe9a0");
        canvas.style.cursor = "default";
        game.mode = "play";
      }
    }
  } else if (game.mode === "challenge") {
    updateChallenge(dt);
  } else if (game.mode === "quiz") {
    updateQuiz(dt);
    canvas.style.cursor = "default";
  } else if (game.mode === "dead" || game.mode === "win") {
    if (game.run && game.mode === "dead" && game.ending && game.ending.kind !== "octopus") {
      driftWorld(dt, game.ending.t);
      settleExtraEvents(game.run, dt);
    }
    updateEnding(dt);
  }
  if (game.run && game.mode !== "title" && game.mode !== "intro") {
    const run = game.run;
    if (run.fact && game.time >= run.fact.until) run.fact = null;
    // A sighting card waits until captions near the top are gone, then shows in full.
    if (run.fact && captionShowing(run)) {
      run.fact.t0 = game.time;
      run.fact.until = game.time + 7;
    }
    if (!run.fact && !captionShowing(run)) {
      const id = run.factQueue.shift();
      if (id) run.fact = { id, t0: game.time, until: game.time + 7 };
    }
  }
  clearInput();
}
