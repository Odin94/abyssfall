import { ANIMAL_DEFS } from "../game/animals.ts";
import type { Companion, Run } from "../game/types.ts";
import {
  ANGLER_FRONT,
  ANGLER_HEADINGS,
  animalFrames,
  IMG,
  anglerFrames,
} from "../assets/sprites.ts";
import { BODY, MAZE_JELLY_SIZE, PLAYER_Y } from "../game/constants.ts";
import { ctx, get2d, viewport } from "../platform/canvas.ts";
import { intersectsViewport } from "./visibility.ts";
import {
  drawAnglerFrame,
  drawAnimal,
  drawRotatedSprite,
  drawShadow,
  drawSprite,
} from "./sprites.ts";
import { game, getRun } from "../game/state.ts";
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

// Prepare one copy of each comb pose at the current canvas scale. Hundreds of maze
// jellies can reuse those pixels instead of downsampling the original sheet per draw.
interface MazeFrame {
  image: HTMLCanvasElement;
  width: number;
  height: number;
}
let mazeFrameWidth = 0;
let mazeFrames: MazeFrame[] = [];

function getMazeFrames() {
  const source = animalFrames.comb;
  if (!source?.length) return mazeFrames;
  const width = Math.max(1, Math.ceil(MAZE_JELLY_SIZE * viewport.viewScale));
  if (width !== mazeFrameWidth) {
    mazeFrameWidth = width;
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

export function drawEntities() {
  const shakePadding = game.shake * 12;
  let currentMazeFrames: MazeFrame[] | undefined;
  for (const e of game.entities) {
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
      const frame = frames[Math.floor(e.t * ANIMAL_DEFS.comb.fps) % frames.length];
      if (!frame) continue;
      const w = e.size;
      const h = (w * frame.height) / frame.width;
      if (!intersectsViewport(e.x, e.y, (w + h) / 2, shakePadding)) continue;
      drawRotatedSprite(frame.image, e.x, e.y, w, h, Math.sin(e.t * 1.5) * 0.08);
    } else if (e.type === "anchor") {
      glow(e.x, e.y, 120, "rgba(200,220,240,0.25)");
      drawAnchor(e.x, e.y, e.size, e.t);
    } else if (e.type === "rock") {
      drawSprite(IMG.rock, e.x, e.y, e.size, e.rot);
    } else if (e.type === "jelly") {
      if (animalFrames.comb?.length) {
        drawAnimal(
          animalFrames.comb,
          Math.floor(e.t * ANIMAL_DEFS.comb.fps),
          e.x,
          e.y,
          e.size * 1.15,
          Math.sin(e.t * 1.5) * 0.08,
          false,
        );
      } else {
        drawSprite(IMG.jelly, e.x, e.y, e.size * (1 + Math.sin(e.t * 3) * 0.05));
      }
    } else if (e.type === "eel") {
      drawSprite(IMG.eel, e.x, e.y, e.size, Math.sin(e.t * 6) * 0.08, e.dir > 0);
    } else if (e.type === "pearl") {
      drawSprite(IMG.pearl, e.x, e.y, e.size * (1 + Math.sin(e.t * 4) * 0.08));
    } else if (e.type === "pet") {
      glow(e.x, e.y, 170, "rgba(255,190,100,0.32)");
      const frame = ANGLER_FRONT[Math.floor(e.t * 6) % ANGLER_FRONT.length];
      drawAnglerFrame(anglerFrames[frame], e.x, e.y, e.size * 1.2);
    } else if (e.type === "friendly") {
      const wobble = e.panicked ? Math.sin(e.t * 45) * 0.16 : Math.sin(e.t * 2 + e.phase) * 0.025;
      const jitter = e.panicked ? Math.sin(e.t * 62) * 5 : e.cautious ? Math.sin(e.t * 18) * 2 : 0;
      ctx.save();
      ctx.shadowColor = e.panicked ? "#ffd17d" : e.cautious ? "#b8eaff" : "#78e9df";
      ctx.shadowBlur = e.panicked ? 26 : e.cautious ? 18 : 10;
      const sizeNow = e.size * (e.panicked ? 1 + Math.sin(e.t * 34) * 0.08 : 1);
      const def = ANIMAL_DEFS[e.species];
      const frame = Math.floor(e.t * def.fps * (e.panicked ? 2 : 1));
      drawAnimal(
        animalFrames[e.species],
        frame,
        e.x + jitter,
        e.y,
        sizeNow,
        wobble,
        def.faceRight ? e.dir < 0 : e.dir > 0,
      );
      ctx.restore();
      if (e.panicked && e.panicFlash > 0) {
        ctx.strokeStyle = `rgba(210,245,255,${e.panicFlash})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.rad + (1 - e.panicFlash / 0.55) * 45, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (e.cautious || e.panicked) {
        ctx.textAlign = "center";
        ctx.font = `800 ${e.panicked ? 36 : 28}px ${BODY}`;
        ctx.fillStyle = e.panicked ? "#ffd17d" : "#d8f5ff";
        ctx.fillText(
          e.panicked ? "!!" : "!",
          e.x,
          e.y - e.size * 0.43 - 20 + Math.sin(e.t * 8) * 4,
        );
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
  if (r.inv > 0 && r.dashing <= 0 && Math.floor(game.time * 12) % 2 === 0) {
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
  if (Math.random() < 0.15) {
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

function drawPet(p: Companion) {
  const vx = -Math.sin(p.angle);
  const vy = Math.cos(p.angle);
  const turn = Math.atan2(vy, vx) / (2 * Math.PI) + 1;
  const heading = Math.round(turn * ANGLER_HEADINGS.length) % ANGLER_HEADINGS.length;
  const { index, flip } = ANGLER_HEADINGS[heading];
  const frame = anglerFrames[index];
  const size = 88 * (1 + Math.sin(p.angle) * 0.12);
  drawAnglerFrame(frame, p.x, p.y, size, flip);
  // Keep the gameplay light attached to the visible lure, including mirrored poses.
  const lamp = frame?.lamp;
  p.lampX = lamp ? p.x + lamp.x * size * (flip ? -1 : 1) : p.x;
  p.lampY = lamp ? p.y + lamp.y * size : p.y - size * 0.3;
}

export function drawBoss(b: NonNullable<Run["boss"]>) {
  ctx.save();
  ctx.globalAlpha = 0.95;
  drawSprite(
    IMG.jelly,
    b.x,
    930,
    300 * (1 + Math.sin(game.time * 3) * 0.05),
    Math.sin(game.time * 2) * 0.08,
  );
  ctx.restore();
}
