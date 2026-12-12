import { H, PLAYER_Y, W } from "../game/constants.ts";
import { clamp01 } from "../game/math.ts";
import { effLight } from "../game/rules.ts";
import { game, getRun } from "../game/state.ts";
import type { Entity } from "../game/types.ts";
import { ctx, get2d } from "../platform/canvas.ts";
import { intersectsViewport } from "./visibility.ts";
import { activeExtra } from "../events/index.ts";

const dark = document.createElement("canvas");
dark.width = W / 2;
dark.height = H / 2;
const dctx = get2d(dark);

// Scale one soft mask for every light. Destination-out still combines overlapping lights
// the same way as drawing the radial gradients individually.
const lightStamp = makeRadialStamp("#000", true);
const glowStamps = new Map<string, HTMLCanvasElement>();

function makeRadialStamp(color: string, light = false) {
  const stamp = document.createElement("canvas");
  const half = light ? 128 : 64;
  stamp.width = stamp.height = half * 2;
  const context = get2d(stamp);
  const gradient = context.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, color);
  if (light) gradient.addColorStop(0.55, "rgba(0,0,0,0.6)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, stamp.width, stamp.height);
  return stamp;
}

function cutLight(x: number, y: number, radius: number, strength: number) {
  if (!intersectsViewport(x, y, radius)) return;
  dctx.globalAlpha = strength;
  dctx.drawImage(lightStamp, (x - radius) / 2, (y - radius) / 2, radius, radius);
}

function cutEntityLight(e: Entity) {
  const fade = e.lightFade ?? 1;
  if (fade <= 0.02) return;

  let radius: number;
  let strength: number;
  let x = e.x;
  switch (e.type) {
    case "mazeJelly":
      radius = 150;
      strength = 0.7;
      break;
    case "jelly":
      radius = 260 + Math.sin(e.t * 2) * 30;
      strength = 0.85;
      break;
    case "eel":
      // Its lures and the crackle around its head.
      x += e.dir * e.size * 0.3;
      radius = 170;
      strength = 0.6;
      break;
    case "pearl":
      radius = 220;
      strength = 0.9;
      break;
    case "boltLight":
      radius = 120;
      strength = 0.9;
      break;
    case "anchor":
      radius = 240;
      strength = 0.9;
      break;
    case "pet":
      radius = 300 + Math.sin(e.t * 4) * 20;
      strength = 1;
      break;
    case "air":
      radius = 110;
      strength = 0.5;
      break;
    case "rock":
      if (e.darkRock) return;
      radius = e.size * 1.5;
      strength = 0.45;
      break;
    case "friendly":
      radius = e.panicked ? 160 : 130;
      strength = e.panicked ? 0.6 : 0.45;
      break;
  }
  cutLight(x, e.y, radius * (0.3 + 0.7 * fade), strength * fade);
}

function entityLightFade(e: Entity, playerX: number, reach: number, deep: number) {
  if (deep === 0 || e.type === "boltLight" || e.type === "pet" || e.type === "anchor") return 1;
  const floor = e.type === "mazeJelly" ? 0.75 : e.type === "jelly" ? 0.12 : 0;
  const dx = e.x - playerX;
  const dy = e.y - PLAYER_Y;
  const limit = reach + 160 * (1 - floor);
  // Beyond this distance the entity is already at its minimum brightness.
  const near =
    Math.abs(dx) >= limit || Math.abs(dy) >= limit
      ? floor
      : clamp01(1 - (Math.hypot(dx, dy) - reach) / 160);
  return 1 - deep * (1 - Math.max(floor, near));
}

export function drawDarkness() {
  const run = getRun();
  const depth = run.depth;
  // Clear blue to 200 m, noticeably dimmer through the Twilight Zone, pitch black at 1,000 m.
  const a =
    depth < 200
      ? (0.12 * depth) / 200
      : Math.min(
          0.995,
          0.12 +
            0.2 * Math.min(1, (depth - 200) / 30) +
            0.675 * Math.min(1, (depth - 200) / 800) ** 1.5,
        );
  if (a <= 0.02) return;
  dctx.globalCompositeOperation = "copy";
  dctx.globalAlpha = 1;
  dctx.fillStyle = a === 0.995 ? "rgba(0,2,8,0.995)" : `rgba(0,2,8,${a})`;
  dctx.fillRect(0, 0, dark.width, dark.height);
  dctx.globalCompositeOperation = "destination-out";

  const light = effLight(run);
  const pet = run.pet;
  const lampX = pet ? (pet.lampX ?? pet.x) : 0;
  const lampY = pet ? (pet.lampY ?? pet.y) : 0;
  cutLight(run.x, PLAYER_Y, light * (1 + Math.sin(game.time * 3) * 0.03), 1);
  cutLight(run.x + run.facing * 150, 400, light * 0.9, run.dark ? 0.15 : 0.6);
  if (pet) {
    cutPetBeam(lampX, lampY);
    cutLight(lampX, lampY, 205, 0.78);
  }

  const deep = clamp01((depth - 400) / 1000);
  const reach = light * 0.45;
  for (const e of game.entities) {
    // Sightings and hit cues use the same fade as the renderer, including at the screen edge.
    e.lightFade = entityLightFade(e, run.x, reach, deep);
    cutEntityLight(e);
  }
  if (run.boss) cutLight(run.boss.x, 870, 420, 0.9);
  for (const l of activeExtra(run)?.lights?.(run) ?? []) cutLight(l.x, l.y, l.r, l.strength);
  for (const p of game.particles) {
    if (!intersectsViewport(p.x, p.y, 40)) continue;
    const fade = clamp01(1 - (Math.hypot(p.x - run.x, p.y - PLAYER_Y) - light) / 400);
    if (fade > 0.02) cutLight(p.x, p.y, 40, 0.4 * fade);
  }
  ctx.drawImage(dark, 0, 0, W, H);

  if (pet) drawPetBeam(lampX, lampY);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  if (pet) glow(lampX, lampY, 60, "rgba(255,200,110,0.45)");
  for (const e of game.entities) {
    switch (e.type) {
      case "jelly":
        ctx.globalAlpha = e.lightFade ?? 1;
        glow(e.x, e.y, 140, `rgba(${e.hue},0.18)`);
        break;
      case "pearl":
        ctx.globalAlpha = e.lightFade ?? 1;
        glow(e.x, e.y, 110, "rgba(255,230,170,0.3)");
        break;
      case "pet":
        ctx.globalAlpha = 1;
        glow(e.x, e.y, 150, "rgba(255,195,105,0.4)");
        break;
      case "friendly":
        ctx.globalAlpha = e.lightFade ?? 1;
        if (e.panicked) glow(e.x, e.y, 125, "rgba(255,210,130,0.28)");
        else glow(e.x, e.y, 80, "rgba(100,235,210,0.12)");
        break;
    }
  }
  ctx.restore();
}

export function glow(x: number, y: number, radius: number, color: string) {
  if (!intersectsViewport(x, y, radius, game.shake * 12)) return;
  let stamp = glowStamps.get(color);
  if (!stamp) {
    stamp = makeRadialStamp(color);
    glowStamps.set(color, stamp);
  }
  ctx.drawImage(stamp, x - radius, y - radius, radius * 2, radius * 2);
}

function cutPetBeam(x: number, y: number) {
  const gradient = dctx.createLinearGradient(x / 2, y / 2, x / 2, (y + 540) / 2);
  gradient.addColorStop(0, "rgba(0,0,0,0.68)");
  gradient.addColorStop(0.34, "rgba(0,0,0,0.42)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  dctx.save();
  dctx.globalAlpha = 0.9;
  dctx.shadowColor = "rgba(0,0,0,0.8)";
  dctx.shadowBlur = 38;
  dctx.fillStyle = gradient;
  dctx.beginPath();
  dctx.moveTo(x / 2 - 18, y / 2);
  dctx.lineTo(x / 2 + 18, y / 2);
  dctx.lineTo(x / 2 + 210, (y + 540) / 2);
  dctx.lineTo(x / 2 - 210, (y + 540) / 2);
  dctx.closePath();
  dctx.fill();
  dctx.restore();
}

function drawPetBeam(x: number, y: number) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const beam = ctx.createLinearGradient(x, y, x, y + 540);
  beam.addColorStop(0, "rgba(255,205,115,0.28)");
  beam.addColorStop(0.32, "rgba(255,185,100,0.13)");
  beam.addColorStop(1, "rgba(255,170,90,0)");
  ctx.fillStyle = beam;
  ctx.shadowColor = "rgba(255,190,100,0.35)";
  ctx.shadowBlur = 52;
  ctx.beginPath();
  ctx.moveTo(x - 18, y);
  ctx.lineTo(x + 18, y);
  ctx.lineTo(x + 210, y + 540);
  ctx.lineTo(x - 210, y + 540);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
