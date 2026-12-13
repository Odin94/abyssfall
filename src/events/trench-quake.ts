import { playSfx } from "../assets/audio.ts";
import { IMG } from "../assets/sprites.ts";
import { BODY, DISPLAY, H, PLAYER_Y, W } from "../game/constants.ts";
import { burst } from "../game/effects.ts";
import { clamp01 } from "../game/math.ts";
import { wallInset, wallSqueeze } from "../game/rules.ts";
import { damage } from "../game/run-events.ts";
import { game } from "../game/state.ts";
import type { Run } from "../game/types.ts";
import { t } from "../i18n/index.ts";
import { ctx } from "../platform/canvas.ts";
import { drawSprite } from "../render/sprites.ts";
import { CAPTION_W, INK, fitFont, surfaceText, surfaceWrapped } from "../render/text.ts";
import type { SpecialEvent } from "./types.ts";

// Trench Quake: the plates grind, both walls close in and boulders break loose
// above the diver. Falling dust marks where the next one will come from.
const ID = "trench-quake";
const TITLE = "Trench Quake";
const INSTRUCTIONS =
  "The walls are breaking. Falling dust shows where the next boulder comes from.";
const BOULDERS = 14;
const WARNING = 1.1;
const SQUEEZE = 150;
const GRAVITY = 520;
const HIT_DAMAGE = 35;

interface Warning {
  side: -1 | 1;
  y: number;
  t: number;
  targetX: number;
}

interface Boulder {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  size: number;
  hit: boolean;
}

interface State {
  t: number;
  spawned: number;
  next: number;
  warnings: Warning[];
  boulders: Boulder[];
}

function state(run: Run) {
  return run.eventState[ID] as State;
}

function edgeX(run: Run, side: -1 | 1) {
  const inset = Math.max(0, wallInset(run.depth));
  return side < 0 ? inset + 10 : W - inset - 10;
}

function launch(run: Run, s: State, w: Warning) {
  const x = edgeX(run, w.side);
  const vy = 140 + Math.random() * 100;
  // Time until it falls past the diver's depth on screen.
  const dy = PLAYER_Y - w.y;
  const time = (-vy + Math.sqrt(vy * vy + 2 * GRAVITY * dy)) / GRAVITY;
  const size = 110 + Math.random() * 60;
  s.boulders.push({
    x,
    y: w.y,
    vx: (w.targetX - x) / time,
    vy,
    rot: Math.random() * 6,
    spin: (Math.random() - 0.5) * 6,
    size,
    hit: false,
  });
  burst(x, w.y, "150,140,130", 16, 240);
  game.shake = Math.max(game.shake, 0.45);
  playSfx("hit");
}

function fall(b: Boulder, dt: number) {
  b.vy += GRAVITY * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.rot += b.spin * dt;
}

export const trenchQuake: SpecialEvent = {
  id: ID,
  title: TITLE,
  instructions: INSTRUCTIONS,
  depth: 8500,

  start(run) {
    game.entities = game.entities.filter((e) => e.type === "pet" || e.type === "friendly");
    run.eventState[ID] = { t: 0, spawned: 0, next: 3, warnings: [], boulders: [] } satisfies State;
    game.shake = 1;
  },

  update(run, dt) {
    const s = state(run);
    s.t += dt;
    const spawning = s.spawned < BOULDERS;
    // The walls close in while boulders fall, and open again once the last has passed.
    const target = spawning || s.boulders.length || s.warnings.length ? SQUEEZE : 0;
    const ease = clamp01(dt * (target ? 0.6 : 0.9));
    wallSqueeze.px += (target - wallSqueeze.px) * ease;
    game.shake = Math.max(game.shake, 0.08 + 0.06 * Math.sin(s.t * 7));

    if (spawning) {
      s.next -= dt;
      if (s.next <= 0) {
        const inset = Math.max(0, wallInset(run.depth));
        const spread = 160;
        s.warnings.push({
          side: Math.random() < 0.5 ? -1 : 1,
          y: 40 + Math.random() * 170,
          t: 0,
          targetX: Math.max(
            inset + 90,
            Math.min(W - inset - 90, run.x + (Math.random() - 0.5) * spread),
          ),
        });
        s.spawned++;
        s.next = 1.5 - 0.6 * (s.spawned / BOULDERS);
      }
    }
    for (const w of s.warnings) {
      w.t += dt;
      if (Math.random() < dt * 40) {
        game.particles.push({
          x: edgeX(run, w.side) + w.side * -Math.random() * 30,
          y: w.y + Math.random() * 20,
          vx: -w.side * (20 + Math.random() * 60),
          vy: 80 + Math.random() * 140,
          life: 1,
          max: 1,
          color: "170,160,145",
          r: 2 + Math.random() * 2,
        });
      }
      if (w.t >= WARNING) launch(run, s, w);
    }
    s.warnings = s.warnings.filter((w) => w.t < WARNING);
    for (const b of s.boulders) {
      fall(b, dt);
      if (!b.hit && Math.hypot(b.x - run.x, b.y - PLAYER_Y) < b.size * 0.36 + 30) {
        b.hit = true;
        burst(b.x, b.y, "150,140,130", 22, 280);
        damage(HIT_DAMAGE, "were crushed by a falling boulder");
        if (game.mode !== "play") return false;
      }
    }
    s.boulders = s.boulders.filter((b) => b.y < H + 200);
    return !spawning && !s.boulders.length && !s.warnings.length && wallSqueeze.px < 2;
  },

  settle(run, dt) {
    const s = state(run);
    s.warnings = [];
    for (const b of s.boulders) fall(b, dt);
    s.boulders = s.boulders.filter((b) => b.y < H + 200);
  },

  stop() {
    wallSqueeze.px = 0;
  },

  drawWorld(run) {
    const s = state(run);
    for (const b of s.boulders) drawSprite(IMG.rock, b.x, b.y, b.size, b.rot);
  },

  lights(run) {
    const s = state(run);
    // A faint glow along both walls shows them closing in.
    const edges = [];
    const glow = 0.12 + 0.25 * clamp01(wallSqueeze.px / SQUEEZE);
    for (let y = 60; y < H; y += 140) {
      for (const side of [-1, 1] as const) {
        edges.push({ x: edgeX(run, side) + side * 30, y, r: 200, strength: glow });
      }
    }
    return [
      ...edges,
      ...s.warnings.map((w) => ({ x: edgeX(run, w.side), y: w.y + 40, r: 190, strength: 0.55 })),
      ...s.boulders.map((b) => ({ x: b.x, y: b.y, r: b.size * 1.4, strength: 0.5 })),
    ];
  },

  drawText(run) {
    const s = state(run);
    const a = Math.min(1, 4.5 - s.t);
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = "center";
    ctx.fillStyle = INK.bone;
    fitFont(t(TITLE), "400", 56, DISPLAY, CAPTION_W);
    surfaceText(t(TITLE), W / 2, 200, s.t);
    ctx.font = `700 26px ${BODY}`;
    ctx.fillStyle = INK.narrator;
    surfaceWrapped(t(INSTRUCTIONS), W / 2, 250, CAPTION_W, 34, s.t - 0.5, 0.012);
    ctx.restore();
  },

  notice(run) {
    return state(run).t < 4.5 ? { heading: t(TITLE), detail: t(INSTRUCTIONS) } : null;
  },
};
