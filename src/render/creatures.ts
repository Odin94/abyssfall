import { ANIMAL_DEFS } from "../game/animals.ts";
import { ANIMAL_SHEETS } from "../game/animal-sheets.ts";
import type { AnglerFrame } from "../assets/sprite-sheets.ts";
import type { Companion, Run } from "../game/types.ts";
import {
  ANGLER_FRONT,
  ANGLER_HEADINGS,
  animalFrames,
  eelFrames,
  IMG,
  anglerFrames,
} from "../assets/sprites.ts";
import { BODY, MAZE_JELLY_MAX, PLAYER_Y } from "../game/constants.ts";
import { ctx, get2d, viewport } from "../platform/canvas.ts";
import { intersectsViewport } from "./visibility.ts";
import {
  drawAnglerFrame,
  drawAnimal,
  drawRotatedSprite,
  drawShadow,
  drawSprite,
  mirror,
  mixImages,
  mixInto,
} from "./sprites.ts";
import { game, getRun } from "../game/state.ts";
import { hideDiverForEnding } from "./ending.ts";
import { glow } from "./lighting.ts";

function drawAnchor(x: number, y: number, s: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 2) * 0.15);
  ctx.strokeStyle = "#9aa6b2";
  ctx.lineWidth = s * 0.09;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, -s * 0.38, s * 0.1, 0, Math.PI * 2);
  ctx.moveTo(0, -s * 0.28);
  ctx.lineTo(0, s * 0.4);
  ctx.moveTo(-s * 0.22, -s * 0.15);
  ctx.lineTo(s * 0.22, -s * 0.15);
  ctx.moveTo(-s * 0.38, s * 0.12);
  ctx.quadraticCurveTo(-s * 0.3, s * 0.42, 0, s * 0.42);
  ctx.quadraticCurveTo(s * 0.3, s * 0.42, s * 0.38, s * 0.12);
  ctx.stroke();
  ctx.restore();
}

// Prepare one copy of each comb pose at the current canvas scale, at the largest
// maze jelly's size (smaller ones are drawn scaled down). Hundreds of maze
// jellies can reuse those pixels instead of downsampling the original sheet per draw.
interface MazeFrame {
  image: HTMLCanvasElement;
  width: number;
  height: number;
}
const MAX_MAZE_BLENDS = 32;
let mazeFrameWidth = 0;
let mazeFrames: MazeFrame[] = [];
const mazeBlends: CanvasRenderingContext2D[] = [];
const mazePoses = new Map<number, CanvasImageSource>();
let mazeBlendsUsed = 0;

function getMazeFrames() {
  const source = animalFrames.comb;
  if (!source?.length) return mazeFrames;
  const width = Math.max(1, Math.ceil(MAZE_JELLY_MAX * viewport.viewScale));
  if (width !== mazeFrameWidth) {
    mazeFrameWidth = width;
    mazeBlends.length = 0;
    mazeFrames = source.map((frame) => {
      const image = document.createElement("canvas");
      image.width = width;
      image.height = Math.max(1, Math.ceil((width * frame.height) / frame.width));
      get2d(image).drawImage(frame, 0, 0, image.width, image.height);
      return { image, width: frame.width, height: frame.height };
    });
  }
  return mazeFrames;
}

function mazePose(frames: MazeFrame[], pose: number) {
  const key = Math.round(pose * 8);
  let image = mazePoses.get(key);
  if (image) return image;
  const index = Math.floor(pose);
  const mix = pose - index;
  const current = frames[index].image;
  const next = frames[(index + 1) % frames.length].image;
  if (mix < 0.02) image = current;
  else if (mix > 0.98) image = next;
  else if (mazeBlendsUsed >= MAX_MAZE_BLENDS) return mixImages(current, next, mix);
  else {
    let context = mazeBlends[mazeBlendsUsed];
    if (!context) {
      const canvas = document.createElement("canvas");
      canvas.width = current.width;
      canvas.height = current.height;
      context = get2d(canvas);
      mazeBlends.push(context);
    }
    mazeBlendsUsed++;
    image = mixInto(context, current, next, mix);
  }
  mazePoses.set(key, image);
  return image;
}

const CALM_GLOW = [0x78, 0xe9, 0xdf];
const WARY_GLOW = [0xb8, 0xea, 0xff];

function mixColor(from: number[], to: number[], amount: number, alpha = 1) {
  const channel = (i: number) => Math.round(from[i] + (to[i] - from[i]) * amount);
  return `rgba(${channel(0)},${channel(1)},${channel(2)},${alpha})`;
}

export function drawEntities() {
  const shakePadding = game.shake * 12;
  let currentMazeFrames: MazeFrame[] | undefined;
  let base: DOMMatrix | undefined;
  mazePoses.clear();
  mazeBlendsUsed = 0;
  for (const e of game.entities) {
    if (
      e.type !== "mazeJelly" &&
      !intersectsViewport(e.x, e.y, Math.max(e.size * 1.15, 240), shakePadding)
    )
      continue;
    if (e.type === "air") {
      ctx.strokeStyle = "rgba(210,245,255,0.9)";
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(
          e.x + Math.sin(e.t * 3 + i) * 10 + (i - 1) * 16,
          e.y + i * 14,
          14 - i * 3,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
      continue;
    }
    if (e.type === "boltLight") {
      ctx.fillStyle = "rgba(255,220,120,0.95)";
      ctx.beginPath();
      ctx.arc(e.x, e.y, 16, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    if (e.type !== "friendly" && e.type !== "mazeJelly" && e.type !== "anchor") {
      drawShadow(e.x, e.y + e.size * 0.3, e.size);
    }
    if (e.type === "mazeJelly") {
      const frames = (currentMazeFrames ??= getMazeFrames());
      if (!frames.length) continue;
      const pose = (e.t * ANIMAL_DEFS.comb.fps) % frames.length;
      const frame = frames[Math.floor(pose)];
      const w = e.size;
      const h = (w * frame.height) / frame.width;
      if (!intersectsViewport(e.x, e.y, (w + h) / 2, shakePadding)) continue;
      const image = mazePose(frames, pose);
      const m = (base ??= ctx.getTransform());
      const tilt = Math.sin(e.t * 1.5 + e.sway) * 0.08;
      const cos = Math.cos(tilt);
      const sin = Math.sin(tilt);
      ctx.setTransform(
        m.a * cos + m.c * sin,
        m.b * cos + m.d * sin,
        m.c * cos - m.a * sin,
        m.d * cos - m.b * sin,
        m.a * e.x + m.c * e.y + m.e,
        m.b * e.x + m.d * e.y + m.f,
      );
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
      ctx.setTransform(m);
    } else if (e.type === "anchor") {
      glow(e.x, e.y, 120, "rgba(200,220,240,0.25)");
      drawAnchor(e.x, e.y, e.size, e.t);
    } else if (e.type === "rock") {
      drawSprite(IMG.rock, e.x, e.y, e.size, e.rot);
    } else if (e.type === "jelly") {
      if (animalFrames.comb?.length) {
        drawAnimal(
          animalFrames.comb,
          e.t * ANIMAL_DEFS.comb.fps,
          e.x,
          e.y,
          e.size * 1.15,
          Math.sin(e.t * 1.5) * 0.08,
          false,
          true,
        );
      } else {
        drawSprite(IMG.jelly, e.x, e.y, e.size * (1 + Math.sin(e.t * 3) * 0.05));
      }
    } else if (e.type === "eel") {
      // Its swim cycle faces right; one loop lasts the sheet's beat.
      const { frames, beat } = ANIMAL_SHEETS.eel;
      // A faint cold-blue shimmer behind it, wavering now and then, hints that it is
      // electric; its outline stays crisp.
      const flicker = 0.1 + 0.06 * Math.abs(Math.sin(e.t * 9) * Math.sin(e.t * 3.1));
      ctx.save();
      ctx.globalAlpha = flicker;
      glow(e.x, e.y, e.size * 0.45, "rgb(140,200,255)");
      ctx.globalAlpha = 1;
      // Its sheet is drawn larger than it was made, so scale it as cleanly as possible.
      ctx.imageSmoothingQuality = "high";
      drawAnimal(eelFrames, (e.t * frames) / beat, e.x, e.y, e.size, 0, e.dir < 0, true);
      ctx.restore();
      drawSparks(e.x, e.y, e.size, e.t);
    } else if (e.type === "pearl") {
      drawSprite(IMG.pearl, e.x, e.y, e.size * (1 + Math.sin(e.t * 4) * 0.08));
    } else if (e.type === "pet") {
      glow(e.x, e.y, 170, "rgba(255,190,100,0.32)");
      // Drift slowly between its two front poses rather than flicking between them.
      const [first, second] = ANGLER_FRONT.map((index) => anglerFrames[index]);
      const size = e.size * 1.2;
      if (first && second) {
        const mix = 0.5 - 0.5 * Math.cos(e.t * 1.6);
        drawRotatedSprite(mixImages(first.image, second.image, mix), e.x, e.y, size, size, 0);
      } else {
        drawAnglerFrame(first, e.x, e.y, size);
      }
    } else if (e.type === "friendly") {
      const def = ANIMAL_DEFS[e.species];
      // Ease into and out of the wary look so it doesn't flash as the diver nears.
      const wary = Math.min(1, e.alert);
      const wobble = e.panicked ? Math.sin(e.t * 45) * 0.16 : Math.sin(e.t * 2 + e.phase) * 0.025;
      const jitter = e.panicked ? Math.sin(e.t * 62) * 5 : Math.sin(e.t * 18) * 2 * wary;
      ctx.save();
      // A see-through animal shows its glow through its body, so its calm glow is
      // fainter; the wary glow is always full.
      const calm = "glow" in def ? def.glow : 1;
      ctx.shadowColor = e.panicked
        ? "#ffd17d"
        : mixColor(CALM_GLOW, WARY_GLOW, wary, calm + (1 - calm) * wary);
      ctx.shadowBlur = e.panicked ? 26 : 10 + 8 * wary;
      // e.size is the animal's longest side; tall sheets are drawn narrower.
      const frame = animalFrames[e.species]?.[0];
      const width = frame ? (e.size * frame.width) / Math.max(frame.width, frame.height) : e.size;
      const height = frame ? (width * frame.height) / frame.width : e.size;
      const blend = "blend" in def && def.blend;
      drawAnimal(
        animalFrames[e.species],
        blend ? e.anim : Math.floor(e.anim),
        e.x + jitter,
        e.y,
        width * (e.panicked ? 1 + Math.sin(e.t * 34) * 0.08 : 1),
        wobble,
        def.faceRight ? e.dir < 0 : e.dir > 0,
        blend,
      );
      ctx.restore();
      if (e.panicked && e.panicFlash > 0) {
        ctx.strokeStyle = `rgba(210,245,255,${e.panicFlash})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.rad + (1 - e.panicFlash / 0.55) * 45, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (e.panicked || wary > 0.01) {
        ctx.save();
        ctx.globalAlpha = e.panicked ? 1 : wary;
        ctx.textAlign = "center";
        ctx.font = `800 ${e.panicked ? 36 : 28}px ${BODY}`;
        ctx.fillStyle = e.panicked ? "#ffd17d" : "#d8f5ff";
        ctx.fillText(e.panicked ? "!!" : "!", e.x, e.y - height / 2 - 20 + Math.sin(e.t * 8) * 4);
        ctx.restore();
      }
    }
  }
}

export function drawPlayer() {
  const run = getRun();
  const r = run;
  if (r.beast && r.beast.eat >= 0.06) {
    return; // swallowed
  }
  if (hideDiverForEnding() || (game.mode === "quiz" && r.quiz?.style === "swim")) return;
  if (r.hurt > 0 && Math.floor(game.time * 12) % 2 === 0) {
    return;
  }
  drawShadow(r.x, 420, 110);
  const tilt = r.vx / 3000 + Math.sin(game.time * 2) * 0.05;
  const behind = r.pet && Math.sin(r.pet.angle) < 0;
  if (r.pet && behind) {
    drawPet(r.pet);
  }
  drawSprite(IMG.diver, r.x, PLAYER_Y, 120, tilt, r.facing < 0);
  if (r.pet && !behind) {
    drawPet(r.pet);
  }
  // bubbles trail
  if (!game.paused && Math.random() < 0.15) {
    game.particles.push({
      x: r.x,
      y: 340,
      vx: (Math.random() - 0.5) * 30,
      vy: -120,
      life: 1,
      max: 1,
      color: "210,240,255",
      r: 3,
    });
  }
}

// A repeatable pseudo-random number in 0..1 for a seed.
function noise(seed: number) {
  const s = Math.sin(seed * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

// Electric arcs that crackle over the eel's body and jump off its head, redrawn in a
// new shape about 14 times a second, with now and then a brighter discharge.
// Now and then a single thin, faint spark crackles briefly along its body.
function drawSparks(x: number, y: number, size: number, t: number) {
  const tick = Math.floor(t * 12);
  // Lit in roughly one moment in five, a few ticks at a time.
  if (noise(Math.floor(t * 2.5) + 0.5) < 0.8) return;
  const seed = tick * 31;
  const x0 = x + (noise(seed) - 0.5) * size * 0.6;
  const y0 = y + (noise(seed + 1) - 0.5) * size * 0.12;
  const x1 = x0 + (noise(seed + 2) - 0.5) * size * 0.25;
  const y1 = y0 + (noise(seed + 3) - 0.5) * size * 0.12;
  const steps = 4;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(200,230,255,0.35)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const jag = i === 0 || i === steps ? 0 : (noise(seed + 10 + i) - 0.5) * size * 0.04;
    const px = x0 + (x1 - x0) * f;
    const py = y0 + (y1 - y0) * f + jag;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPet(p: Companion) {
  const vx = -Math.sin(p.angle);
  const vy = Math.cos(p.angle);
  const turn = Math.atan2(vy, vx) / (2 * Math.PI) + 1;
  // Blend from the pose for one heading to the next as it circles, so it turns
  // smoothly instead of snapping between poses.
  const count = ANGLER_HEADINGS.length;
  const position = (turn * count) % count;
  const from = ANGLER_HEADINGS[Math.floor(position) % count];
  const to = ANGLER_HEADINGS[(Math.floor(position) + 1) % count];
  const mix = position - Math.floor(position);
  const size = 88 * (1 + Math.sin(p.angle) * 0.12);
  const a = anglerFrames[from.index];
  const b = anglerFrames[to.index];
  if (!a || !b) {
    drawAnglerFrame(a, p.x, p.y, size, from.flip);
    p.lampX = p.x;
    p.lampY = p.y - size * 0.3;
    return;
  }
  const pose = (frame: AnglerFrame, flip?: boolean) => (flip ? mirror(frame.image) : frame.image);
  drawRotatedSprite(mixImages(pose(a, from.flip), pose(b, to.flip), mix), p.x, p.y, size, size, 0);
  // Keep the gameplay light attached to the visible lure as it moves between poses.
  const lampX = (frame: AnglerFrame, flip?: boolean) => frame.lamp.x * (flip ? -1 : 1);
  p.lampX = p.x + (lampX(a, from.flip) * (1 - mix) + lampX(b, to.flip) * mix) * size;
  p.lampY = p.y + (a.lamp.y * (1 - mix) + b.lamp.y * mix) * size;
}

export function drawBoss(b: NonNullable<Run["boss"]>) {
  ctx.save();
  ctx.globalAlpha = 0.95;
  // A giant comb jelly: the comb jelly's swim cycle, scaled up.
  if (animalFrames.comb?.length) {
    drawAnimal(
      animalFrames.comb,
      game.time * ANIMAL_DEFS.comb.fps * 0.6,
      b.x,
      930,
      220,
      Math.sin(game.time * 2) * 0.08,
      false,
      true,
    );
  } else {
    drawSprite(
      IMG.jelly,
      b.x,
      930,
      300 * (1 + Math.sin(game.time * 3) * 0.05),
      Math.sin(game.time * 2) * 0.08,
    );
  }
  ctx.restore();
}
