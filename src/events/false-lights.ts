import { playSfx } from "../assets/audio.ts";
import { anglerFrames, IMG } from "../assets/sprites.ts";
import { BODY, DISPLAY, H, PLAYER_Y, W } from "../game/constants.ts";
import { burst, pop } from "../game/effects.ts";
import { clamp01, shuffle } from "../game/math.ts";
import { progression, saveMeta } from "../game/progression.ts";
import { laneGeom } from "../game/rules.ts";
import { damage } from "../game/run-events.ts";
import { game } from "../game/state.ts";
import type { Companion, Run } from "../game/types.ts";
import { t } from "../i18n/index.ts";
import { ctx } from "../platform/canvas.ts";
import { glow } from "../render/lighting.ts";
import { drawAnglerFrame, drawSprite } from "../render/sprites.ts";
import { INK, surfaceText } from "../render/text.ts";
import type { SpecialEvent } from "./types.ts";

// False Lights: the anglerfish companion swims off into the dark and hides among
// the lures of bigger anglerfish. Only one light in each wave is your friend.
const ID = "false-lights";
const TITLE = "False Lights";
const INSTRUCTIONS =
  "Your little light hides among lures. Follow the one that drifts, not the ones that twitch.";
const WAVES = [3, 4, 5];
// Seconds a light takes to rise from below the screen to the diver.
const RISE_TIME = 3.6;
const START_Y = H + 140;
const LURE_DAMAGE = 30;
const FOUND_XP = 40;
// Where the lure hangs in the big anglerfish picture, from its centre, in picture widths.
const LURE_OFFSET = { x: -152 / 565, y: -52 / 565 };
const BIG_FISH = 330;

interface Light {
  x: number;
  y: number;
  real: boolean;
  phase: number;
  flip: boolean;
  // Seconds since its jaws snapped, or -1.
  snap: number;
  gone: boolean;
}

interface State {
  wave: number;
  // Seconds until the next wave rises.
  next: number;
  lights: Light[];
  found: number;
  pet: Companion | null;
  // The companion swimming away at the start.
  away: { x: number; y: number; t: number } | null;
  t: number;
  end: number;
}

function state(run: Run) {
  return run.eventState[ID] as State;
}

function riseSpeed() {
  return (START_Y - PLAYER_Y) / RISE_TIME;
}

// Lures twitch in a steady rhythm; the real light drifts and now and then looks back.
function lightOffset(l: Light, time: number) {
  if (l.real) {
    return { x: Math.sin(time * 1.1 + l.phase) * 22, y: Math.sin(time * 0.8 + l.phase) * 8 };
  }
  const beat = (time * 1.3 + l.phase) % 1;
  const jerk = beat < 0.1 ? Math.sin((beat / 0.1) * Math.PI) * 14 : 0;
  return { x: 0, y: -jerk };
}

function lightAlpha(l: Light, time: number) {
  if (!l.real) return 1;
  const beat = (time * 0.45 + l.phase) % 1;
  // Two quick blinks, like a wave hello.
  return beat > 0.86 && (beat < 0.9 || (beat > 0.93 && beat < 0.97)) ? 0.25 : 1;
}

function spawnWave(run: Run, s: State) {
  const count = WAVES[s.wave];
  const { inset, lw } = laneGeom(run.depth);
  const lanes = shuffle([0, 1, 2, 3, 4]).slice(0, count);
  const real = Math.floor(Math.random() * count);
  s.lights = lanes.map((lane, i) => ({
    x: inset + lw * (lane + 0.5),
    y: START_Y + Math.random() * 60,
    real: i === real,
    phase: Math.random(),
    flip: Math.random() < 0.5,
    snap: -1,
    gone: false,
  }));
  s.wave++;
}

function touch(run: Run, s: State, l: Light) {
  if (l.real) {
    l.gone = true;
    s.found++;
    run.bonusXp += FOUND_XP;
    burst(l.x, l.y, "255,195,105", 26, 300);
    pop(l.x, l.y - 50, t("There you are! +{xp} XP", { xp: FOUND_XP }), INK.reward);
    playSfx("dash");
    return;
  }
  l.snap = 0;
  burst(l.x, l.y, "255,120,90", 18, 260);
  damage(LURE_DAMAGE, "followed a false light");
}

export const falseLights: SpecialEvent = {
  id: ID,
  title: TITLE,
  instructions: INSTRUCTIONS,
  depth: 2600,

  start(run) {
    game.entities = game.entities.filter((e) => e.type === "pet" || e.type === "friendly");
    const s: State = {
      wave: 0,
      next: 2.6,
      lights: [],
      found: 0,
      pet: run.pet,
      away: run.pet ? { x: run.pet.x, y: run.pet.y, t: 0 } : null,
      t: 0,
      end: -1,
    };
    run.pet = null;
    run.eventState[ID] = s;
  },

  settle(run, dt) {
    const s = state(run);
    if (s.away) {
      s.away.t += dt;
      s.away.y += (180 + s.away.t * 700) * dt;
    }
    for (const l of s.lights) {
      if (l.gone) continue;
      if (l.snap >= 0) {
        l.snap += dt;
        if (l.snap > 0.5) l.gone = true;
      } else l.y -= riseSpeed() * dt;
    }
  },

  update(run, dt) {
    const s = state(run);
    s.t += dt;
    if (s.away) {
      s.away.t += dt;
      s.away.y += (180 + s.away.t * 700) * dt;
      if (s.away.y > H + 120) s.away = null;
    }
    if (s.end >= 0) {
      s.end -= dt;
      return s.end <= 0;
    }
    const vy = riseSpeed();
    for (const l of s.lights) {
      if (l.snap >= 0) {
        l.snap += dt;
        if (l.snap > 0.5) l.gone = true;
        continue;
      }
      if (l.gone) continue;
      l.y -= vy * dt;
      const o = lightOffset(l, game.time);
      if (Math.hypot(l.x + o.x - run.x, l.y + o.y - PLAYER_Y) < 62) {
        touch(run, s, l);
        if (game.mode !== "play") return false;
      }
      if (l.y < -80) {
        l.gone = true;
        if (l.real) pop(W / 2, 300, t("Your friend slipped past you…"), INK.muted);
      }
    }
    const waveOver = s.lights.every((l) => l.gone);
    if (waveOver && s.wave < WAVES.length) {
      s.next -= dt;
      if (s.next <= 0) {
        spawnWave(run, s);
        s.next = 0.9;
      }
    } else if (waveOver) {
      // The companion comes back either way; finding it once wins you one if you had none.
      run.pet = s.pet ?? (s.found > 0 ? { x: run.x, y: H + 80, angle: 0 } : null);
      if (run.pet) {
        run.pet.y = H + 80;
        if (!run.practice) {
          progression.meta.anglerUnlocked = true;
          saveMeta();
        }
        pop(W / 2, 300, t("Your little light finds its way back to you."), INK.reward);
      }
      s.end = 1.2;
    }
    return false;
  },

  stop(run) {
    const s = run.eventState[ID] as State | undefined;
    if (s && !run.pet && s.pet) run.pet = s.pet;
  },

  drawWorld(run) {
    const s = state(run);
    for (const l of s.lights) {
      if (l.gone || l.real) continue;
      const o = lightOffset(l, game.time);
      const lx = l.x + o.x;
      const ly = l.y + o.y;
      const lunge = l.snap >= 0 ? Math.sin(clamp01(l.snap / 0.25) * Math.PI * 0.5) : 0;
      const size = BIG_FISH * (1 + lunge * 0.5);
      const dir = l.flip ? -1 : 1;
      const cx = lx - LURE_OFFSET.x * size * dir;
      const cy = ly - LURE_OFFSET.y * size + lunge * -60;
      ctx.save();
      ctx.globalAlpha = 0.8;
      drawSprite(IMG.angler, cx, cy, size, 0, l.flip);
      ctx.restore();
    }
    for (const l of s.lights) {
      if (l.gone || !l.real) continue;
      const o = lightOffset(l, game.time);
      ctx.save();
      ctx.globalAlpha = 0.85;
      drawAnglerFrame(anglerFrames[0], l.x + o.x, l.y + o.y + 34, 92);
      ctx.restore();
    }
    if (s.away) {
      drawAnglerFrame(anglerFrames[0], s.away.x, s.away.y, 88);
    }
  },

  lights(run) {
    const s = state(run);
    const cuts = s.lights
      .filter((l) => !l.gone && l.snap < 0)
      .map((l) => {
        const o = lightOffset(l, game.time);
        const r = l.real ? 125 : 95;
        return { x: l.x + o.x, y: l.y + o.y, r, strength: 0.7 * lightAlpha(l, game.time) };
      });
    if (s.away) cuts.push({ x: s.away.x, y: s.away.y, r: 220, strength: 0.8 });
    return cuts;
  },

  drawLit(run) {
    const s = state(run);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const l of s.lights) {
      if (l.gone || l.snap >= 0) continue;
      const o = lightOffset(l, game.time);
      ctx.globalAlpha = lightAlpha(l, game.time);
      glow(l.x + o.x, l.y + o.y, 70, "rgba(255,195,105,0.55)");
      glow(l.x + o.x, l.y + o.y, 16, "rgba(255,240,200,0.9)");
    }
    if (s.away) {
      ctx.globalAlpha = 1;
      glow(s.away.x, s.away.y, 120, "rgba(255,195,105,0.4)");
    }
    ctx.restore();
  },

  drawText(run) {
    const s = state(run);
    const a = Math.min(1, 4.5 - s.t);
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = "center";
    ctx.fillStyle = INK.bone;
    ctx.font = `56px ${DISPLAY}`;
    surfaceText(t(TITLE), W / 2, 200, s.t);
    ctx.font = `700 26px ${BODY}`;
    ctx.fillStyle = INK.narrator;
    surfaceText(t(INSTRUCTIONS), W / 2, 250, s.t - 0.5, 0.012);
    ctx.restore();
  },

  notice(run) {
    const s = state(run);
    return s.t < 4.5 ? { heading: t(TITLE), detail: t(INSTRUCTIONS) } : null;
  },
};
