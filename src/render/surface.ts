import {
  BOAT_W,
  BOAT_X,
  CAM_END,
  H,
  INTRO_END,
  JUMP_END,
  JUMP_START,
  WATERLINE,
} from "../game/constants.ts";
import { IMG } from "../assets/sprites.ts";
import { boatBob, deckPos, introDiverX } from "../game/layout.ts";
import { input } from "../platform/input.ts";
import { ctx } from "../platform/canvas.ts";
import { scene } from "./visibility.ts";
import { drawSprite } from "./sprites.ts";
import { drawTitleUI } from "./screens.ts";
import { game } from "../game/state.ts";
import { lerp } from "../game/math.ts";
import { waterColor } from "./world.ts";

const IDLE_FRAMES = [
  { x: 0, y: 0, w: 342, h: 588 },
  { x: 346, y: 0, w: 273, h: 593 },
  { x: 623, y: 0, w: 314, h: 597 },
  { x: 0, y: 601, w: 384, h: 581 },
];

function drawSurface(camY: number) {
  ctx.save();
  ctx.translate(0, -camY);
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, WATERLINE);
  sky.addColorStop(0, "#060c18");
  sky.addColorStop(1, "#2c4560");
  ctx.fillStyle = sky;
  ctx.fillRect(scene.left, 0, scene.width, WATERLINE);
  // underwater
  const [top, bot] = waterColor(0);
  const g = ctx.createLinearGradient(0, WATERLINE, 0, CAM_END + H);
  g.addColorStop(0, `rgb(${top})`);
  g.addColorStop(1, `rgb(${bot})`);
  ctx.fillStyle = g;
  ctx.fillRect(scene.left, WATERLINE, scene.width, CAM_END + H);
  // boat
  const bh = (BOAT_W * 627) / 1251;
  const btop = WATERLINE - 0.82 * bh + boatBob();
  if (IMG.boat.complete && IMG.boat.naturalWidth) {
    ctx.save();
    ctx.translate(BOAT_X, btop + bh / 2);
    ctx.rotate(Math.sin(game.time * 0.9) * 0.015);
    ctx.drawImage(IMG.boat, -BOAT_W / 2, -bh / 2, BOAT_W, bh);
    ctx.restore();
  }
  // diver
  const d = deckPos();
  const DH = 190;
  if (game.mode === "title" || game.introT < JUMP_START) {
    const crouch =
      game.mode === "intro" ? Math.sin((game.introT / JUMP_START) * Math.PI) * 0.12 : 0;
    const f = IDLE_FRAMES[game.mode === "title" ? Math.floor(game.time * 0.5) % 4 : 1];
    if (IMG.diverIdle.complete && IMG.diverIdle.naturalWidth) {
      const dw = (DH * f.w) / f.h;
      const dh = DH * (1 - crouch);
      ctx.drawImage(IMG.diverIdle, f.x, f.y, f.w, f.h, d.x - dw / 2, d.y - dh, dw, dh);
    }
  } else if (game.introT < JUMP_END) {
    const t = (game.introT - JUMP_START) / (JUMP_END - JUMP_START);
    const x = introDiverX();
    const y = d.y - DH / 2 - Math.sin(t * Math.PI) * 170 + t * (WATERLINE + 60 - d.y);
    drawSprite(IMG.diver, x, y, 140, -0.4 - t * 1.6, true);
  } else {
    const t = Math.min(1, (game.introT - JUMP_END) / (INTRO_END - JUMP_END));
    const y = lerp(WATERLINE + 60, 380 + CAM_END, t);
    drawSprite(IMG.diver, introDiverX(), y, 120, Math.sin(game.time * 2) * 0.05);
  }
  // waves over the hull
  ctx.fillStyle = "rgba(40,110,150,0.55)";
  ctx.beginPath();
  const left = Math.floor(scene.left / 20) * 20;
  const right = Math.ceil(scene.right / 20) * 20;
  ctx.moveTo(left, WATERLINE + 40);
  for (let x = left; x <= right; x += 20) {
    ctx.lineTo(
      x,
      WATERLINE + Math.sin(x * 0.012 + game.time * 1.5) * 6 + Math.sin(x * 0.03 - game.time) * 3,
    );
  }
  ctx.lineTo(right, WATERLINE + 40);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawIntro() {
  const t = Math.min(1, Math.max(0, (game.introT - JUMP_END) / (INTRO_END - JUMP_END)));
  const e = t * t * (3 - 2 * t);
  drawSurface(e * CAM_END);
  const a = Math.max(0, 1 - game.introT / 0.5);
  if (!input.touch && a > 0) {
    ctx.globalAlpha = a;
    drawTitleUI();
    ctx.globalAlpha = 1;
  }
}

export function drawTitle() {
  drawSurface(0);
  if (!input.touch) drawTitleUI();
}
