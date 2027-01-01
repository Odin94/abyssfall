import { beastGap } from "../game/beast.ts";
import { H, PX, W } from "../game/constants.ts";
import { IMG } from "../assets/sprites.ts";
import { ctx } from "../platform/canvas.ts";
import { frostEdgeFade, scene, type shakeTransform } from "./visibility.ts";
import { drawRippling } from "./sprites.ts";
import { game, getRun } from "../game/state.ts";
import { glow } from "./lighting.ts";
import { lerp } from "../game/math.ts";
import { wallInset, wallReveal } from "../game/rules.ts";

export function waterColor(depth: number) {
  const t = depth < 200 ? (0.12 * depth) / 200 : 0.12 + 0.88 * Math.min(1, (depth - 200) / 800);
  const top = [
    Math.round(lerp(40, 4, t)),
    Math.round(lerp(130, 10, t)),
    Math.round(lerp(170, 24, t)),
  ].join(",");
  const bot = [
    Math.round(lerp(14, 1, t)),
    Math.round(lerp(60, 4, t)),
    Math.round(lerp(100, 12, t)),
  ].join(",");
  return [top, bot];
}

let wallPattern: CanvasPattern | null = null;

export function drawWorld() {
  const run = game.run;
  const depth = run ? run.depth : 0;
  const [top, bot] = waterColor(depth);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgb(${top})`);
  g.addColorStop(1, `rgb(${bot})`);
  ctx.fillStyle = g;
  ctx.fillRect(scene.left, 0, scene.width, H);

  // marine snow
  ctx.fillStyle = "rgba(220,235,255,0.35)";
  const off = run ? (run.wallOff * 2) % 1e6 : game.time * 60;
  for (let i = 0; i < (90 * scene.width) / W; i++) {
    const x = scene.left + ((i * 197 + Math.sin(game.time * 0.5 + i) * 20) % scene.width);
    const y = H - ((i * 331 + off * (0.5 + (i % 3) * 0.25)) % (H + 20));
    ctx.fillRect(x, y, 3, 3);
  }
}

// Trench walls: drawn fully opaque, on top of water, snow and sea life
export function drawWalls() {
  const run = game.run;
  const depth = run ? run.depth : 0;
  const reveal = wallReveal(depth);
  if (reveal === 0) return;
  const inset = wallInset(depth, -scene.left);
  if (IMG.wall.complete && IMG.wall.naturalWidth && !wallPattern) {
    wallPattern = ctx.createPattern(IMG.wall, "repeat");
  }
  const wo = run ? run.wallOff : 0;
  const tileH = IMG.wall.naturalHeight || 1024;
  const step = 40;
  const phase = ((wo % step) + step) % step;
  for (const side of [0, 1]) {
    ctx.save();
    ctx.beginPath();
    const baseX = side === 0 ? scene.left : scene.right;
    ctx.moveTo(baseX, -step * 2);
    // Sample at world-anchored rows so the jagged edge scrolls rigidly instead of wobbling
    for (let y = -step * 2 - phase; y <= H + step * 2; y += step) {
      const wy = y + wo;
      const jag = (Math.sin(wy * 0.013 + side * 4) * 28 + Math.sin(wy * 0.05) * 10) * reveal;
      ctx.lineTo(side === 0 ? inset + jag : W - inset - jag, y);
    }
    ctx.lineTo(baseX, H + step * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = "#0b1622";
    ctx.fillRect(scene.left, 0, scene.width, H);
    if (wallPattern) {
      const wp = wo % tileH;
      ctx.translate(0, -wp);
      ctx.fillStyle = wallPattern;
      ctx.fillRect(scene.left, wp - 20, scene.width, H + 40);
      ctx.translate(0, wp);
    }
    ctx.fillStyle = "rgba(0,10,25,0.45)";
    ctx.fillRect(scene.left, 0, scene.width, H);
    ctx.restore();
  }
}

export function drawBeastWorld() {
  const run = game.run;
  const r = run;
  const b = r && r.beast;
  if (!b || game.mode !== "play") {
    return;
  }
  let size = 760;
  let bx = r.x;
  let by;
  if (b.eat >= 0) {
    // instant violent snap: overshoot past the diver, jitter, swell toward the camera
    const e = b.eat;
    const jitter = game.paused ? 0 : 40;
    by = 380 + 60 - Math.min(1, e / 0.08) * 220 + (Math.random() - 0.5) * jitter;
    bx += (Math.random() - 0.5) * jitter;
    size = 760 + Math.min(1, e / 0.1) * 700;
    ctx.fillStyle = `rgba(120,0,0,${Math.min(0.6, e * 1.5)})`;
    ctx.fillRect(scene.left, 0, scene.width, H);
  } else {
    by = 380 + beastGap(b, r.depth) * PX + 260;
    if (by > H + 500) {
      return;
    }
    bx = r.x + Math.sin(game.time * 0.8) * 40;
  }
  by += Math.sin(game.time * 2) * 6;
  glow(bx, by - 200, 420, "rgba(255,30,40,0.35)");
  drawRippling(IMG.beast, bx, by, size, game.time);
}

// Abyssal cold: icy edges and colder snow tint below ~4,000 m.
export function drawFrost(shake?: ReturnType<typeof shakeTransform>) {
  const run = getRun();
  const k = Math.max(0, Math.min(1, (run.depth - 3900) / 300));
  if (k <= 0) return;
  ctx.save();
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, "rgba(160,220,255,0)");
  g.addColorStop(1, `rgba(170,225,255,${0.22 * k})`);
  ctx.fillStyle = g;
  ctx.fillRect(scene.left, 0, scene.width, H);
  ctx.fillStyle = `rgba(225,245,255,${0.5 * k})`;
  for (let i = 0; i < (40 * scene.width) / W; i++) {
    const x = scene.left + ((i * 263 + Math.sin(game.time * 0.7 + i) * 30) % scene.width);
    const y = H - ((i * 419 + run.wallOff * 1.4) % (H + 20));
    ctx.globalAlpha = frostEdgeFade(x, shake);
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}
