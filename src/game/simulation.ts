import { allowAudio, playSfx, playVoice } from "../assets/audio.ts";
import { t } from "../i18n/index.ts";
import { canvas } from "../platform/canvas.ts";
import { hit, input } from "../platform/input.ts";
import { BOTTOM, INTRO_END, JUMP_END, W, WATERLINE } from "./constants.ts";
import { MILESTONES } from "./content.ts";
import { updatePlay } from "./dive.ts";
import { burst, pop } from "./effects.ts";
import {
  DIVE_BTN,
  RESET_BTN,
  RESET_NO,
  RESET_YES,
  RETURN_BTN,
  choiceRect,
  introDiverX,
  shopFx,
  shopRect,
} from "./layout.ts";
import { inRect, retain } from "./math.ts";
import { startQuiz, updateChallenge, updateQuiz } from "./minigames.ts";
import { META_DEFS, lvl, metaCost, progression, saveMeta } from "./progression.ts";
import { createRun, game, getRun } from "./state.ts";

function newRun() {
  allowAudio();
  game.run = createRun(progression.meta.lv);
  game.entities = [];
  game.particles = [];
  game.pops = [];
  game.mode = "play";
}

export function update(dt: number) {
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
    const b = RETURN_BTN;
    const over = inRect(input.mouse, b.x, b.y, b.w, b.h);
    canvas.style.cursor = over ? "pointer" : "default";
    if (hit("Enter") || inRect(input.clickPos, b.x, b.y, b.w, b.h)) {
      game.mode = "title";
    }
  }
  if (game.run && game.mode !== "title" && game.mode !== "intro") {
    const run = game.run;
    // A waiting introduction cuts the one on screen short (after at least 2.5 s), so
    // each animal is introduced while it is still in view.
    if (run.fact && run.factQueue.length) {
      run.fact.until = Math.min(run.fact.until, Math.max(game.time + 0.5, run.fact.t0 + 2.5));
    }
    if (run.fact && game.time >= run.fact.until) run.fact = null;
    if (!run.fact) {
      const id = run.factQueue.shift();
      if (id) run.fact = { id, t0: game.time, until: game.time + 7 };
    }
  }
  for (const k in input.pressed) {
    delete input.pressed[k];
  }
  input.clickPos = null;
  input.skipToQuiz = false;
}
