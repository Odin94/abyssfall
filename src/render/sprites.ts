import type { AnglerFrame } from "../assets/sprite-sheets.ts";
import { IMG } from "../assets/sprites.ts";
import { ctx, get2d } from "../platform/canvas.ts";

export function drawRotatedSprite(
  image: CanvasImageSource,
  x: number,
  y: number,
  w: number,
  h: number,
  rotation: number,
  flip = false,
) {
  ctx.save();
  ctx.translate(x, y);
  if (rotation) ctx.rotate(rotation);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(image, -w / 2, -h / 2, w, h);
  ctx.restore();
}

export function drawAnimal(
  frames: HTMLCanvasElement[] | undefined,
  frameIdx: number,
  x: number,
  y: number,
  w: number,
  rot: number,
  flip: boolean,
) {
  const f = frames?.[frameIdx % frames.length];
  if (!f) return;
  const h = (w * f.height) / f.width;
  drawRotatedSprite(f, x, y, w, h, rot, flip);
}

export function drawAnglerFrame(
  frame: AnglerFrame | undefined,
  x: number,
  y: number,
  size: number,
  flip = false,
) {
  if (!frame) {
    drawSprite(IMG.angler, x, y, size, 0, flip);
    return;
  }
  drawRotatedSprite(frame.image, x, y, size, size, 0, flip);
}

export function drawSprite(
  im: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  rot = 0,
  flip = false,
) {
  if (!im.complete || !im.naturalWidth) {
    ctx.fillStyle = "#5a7";
    ctx.beginPath();
    ctx.arc(x, y, w / 3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const h = (w * im.naturalHeight) / im.naturalWidth;
  drawRotatedSprite(im, x, y, w, h, rot, flip);
}

const shadowImg = document.createElement("canvas");
shadowImg.width = 128;
shadowImg.height = 64;
{
  const s = get2d(shadowImg);
  const g = s.createRadialGradient(64, 32, 0, 64, 32, 64);
  g.addColorStop(0, "rgba(0,0,10,0.55)");
  g.addColorStop(1, "rgba(0,0,10,0)");
  s.fillStyle = g;
  s.scale(1, 0.5);
  s.fillRect(0, 0, 128, 128);
}
export function drawShadow(x: number, y: number, w: number) {
  ctx.drawImage(shadowImg, x - w / 2, y - w / 4 + 10, w, w / 2);
}
