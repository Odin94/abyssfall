import { H, PLAYER_Y, W } from "../game/constants.ts";
import { clamp01 } from "../game/math.ts";
import { effLight, entityLightFade } from "../game/rules.ts";
import { game, getRun } from "../game/state.ts";
import type { Entity } from "../game/types.ts";
import { ctx, get2d } from "../platform/canvas.ts";
import { intersectsViewport, scene } from "./visibility.ts";
import { activeExtra } from "../events/index.ts";

const dark = document.createElement("canvas");
dark.width = W / 2;
dark.height = H / 2;
const dctx = get2d(dark);

// Scale one soft mask for every light. Destination-out still combines overlapping lights
// the same way as drawing the radial gradients individually.
const lightStamp = makeRadialStamp("#000", true);
const beamMask = makePetBeam(true);
const beamLight = makePetBeam(false);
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
  dctx.drawImage(lightStamp, x - radius, y - radius, radius * 2, radius * 2);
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
  // Overlapping swarm lights have soft edges, so a third of the usual mask
  // resolution on each axis preserves their shape at a ninth of the pixel cost.
  const divisor = run.maze ? 6 : 2;
  const width = Math.ceil(scene.width / divisor);
  if (dark.width !== width) dark.width = width;
  if (dark.height !== H / divisor) dark.height = H / divisor;
  const sx = dark.width / scene.width;
  dctx.setTransform(sx, 0, 0, 1 / divisor, -scene.left * sx, 0);
  dctx.globalCompositeOperation = "copy";
  dctx.globalAlpha = 1;
  dctx.fillStyle = a === 0.995 ? "rgba(0,2,8,0.995)" : `rgba(0,2,8,${a})`;
  dctx.fillRect(scene.left, 0, scene.width, H);
  dctx.globalCompositeOperation = "destination-out";

  const light = effLight(run);
  const pet = run.pet;
  const lampX = pet ? (pet.lampX ?? pet.x) : 0;
  const lampY = pet ? (pet.lampY ?? pet.y) : 0;
  cutLight(run.x, PLAYER_Y, light * (1 + Math.sin(game.time * 3) * 0.03), 1);
  cutLight(run.x + run.facing * 150, 400, light * 0.9, run.dark ? 0.15 : 0.6);
  if (pet) {
    dctx.globalAlpha = 1;
    dctx.drawImage(
      beamMask.stamp,
      lampX - beamMask.stamp.width,
      lampY - beamMask.pad * 2,
      beamMask.stamp.width * 2,
      beamMask.stamp.height * 2,
    );
    cutLight(lampX, lampY, 205, 0.78);
  }

  for (const e of game.entities) {
    // Sightings and hit cues use the same fade as the renderer, including at the screen edge.
    e.lightFade = entityLightFade(e, run);
    cutEntityLight(e);
  }
  if (run.boss) cutLight(run.boss.x, 870, 420, 0.9);
  for (const l of activeExtra(run)?.lights?.(run) ?? []) cutLight(l.x, l.y, l.r, l.strength);
  for (const p of game.particles) {
    if (!intersectsViewport(p.x, p.y, 40)) continue;
    const fade = clamp01(1 - (Math.hypot(p.x - run.x, p.y - PLAYER_Y) - light) / 400);
    if (fade > 0.02) cutLight(p.x, p.y, 40, 0.4 * fade);
  }
  ctx.drawImage(dark, scene.left, 0, scene.width, H);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  if (pet) {
    ctx.drawImage(beamLight.stamp, lampX - beamLight.stamp.width / 2, lampY - beamLight.pad);
    glow(lampX, lampY, 60, "rgba(255,200,110,0.45)");
  }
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

function makePetBeam(mask: boolean) {
  const height = mask ? 270 : 540;
  const blur = mask ? 38 : 52;
  const pad = blur * 2;
  const stamp = document.createElement("canvas");
  stamp.width = 2 * (210 + pad);
  stamp.height = height + 2 * pad;
  const g = get2d(stamp);
  g.translate(stamp.width / 2, pad);
  const beam = g.createLinearGradient(0, 0, 0, height);
  if (mask) {
    beam.addColorStop(0, "rgba(0,0,0,0.68)");
    beam.addColorStop(0.34, "rgba(0,0,0,0.42)");
    beam.addColorStop(1, "rgba(0,0,0,0)");
    g.globalAlpha = 0.9;
    g.shadowColor = "rgba(0,0,0,0.8)";
  } else {
    beam.addColorStop(0, "rgba(255,205,115,0.28)");
    beam.addColorStop(0.32, "rgba(255,185,100,0.13)");
    beam.addColorStop(1, "rgba(255,170,90,0)");
    g.globalCompositeOperation = "lighter";
    g.shadowColor = "rgba(255,190,100,0.35)";
  }
  g.shadowBlur = blur;
  g.fillStyle = beam;
  g.beginPath();
  g.moveTo(-18, 0);
  g.lineTo(18, 0);
  g.lineTo(210, height);
  g.lineTo(-210, height);
  g.closePath();
  g.fill();
  return { stamp, pad };
}
