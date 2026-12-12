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
  blend = false,
) {
  if (!frames?.length) return;
  const f = frames[Math.floor(frameIdx) % frames.length];
  const h = (w * f.height) / f.width;
  const image = blend ? blendFrames(frames, frameIdx) : f;
  drawRotatedSprite(image, x, y, w, h, rot, flip);
}

const blendContexts = new Map<string, CanvasRenderingContext2D>();

// Cross-fades from pose floor(frameIdx) to the next by the fraction of frameIdx.
// Frames must share one size. Returns a scratch canvas that the next call reuses,
// so draw it before blending again. Drawing the mix once means a caller's glow is
// cast by a single silhouette.
export function blendFrames(frames: CanvasImageSource[], frameIdx: number): CanvasImageSource {
  const index = Math.floor(frameIdx);
  const current = frames[index % frames.length] as HTMLCanvasElement;
  return mixImages(current, frames[(index + 1) % frames.length], frameIdx - index);
}

// Cross-fades from one image to another of the same size, on the same scratch
// canvases as blendFrames.
export function mixImages(
  current: HTMLCanvasElement,
  next: CanvasImageSource,
  mix: number,
): CanvasImageSource {
  if (mix < 0.02) return current;
  if (mix > 0.98) return next;
  const { width, height } = current;
  const key = `${width}x${height}`;
  let context = blendContexts.get(key);
  if (!context) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    context = get2d(canvas);
    blendContexts.set(key, context);
  } else {
    context.globalCompositeOperation = "source-over";
    context.globalAlpha = 1;
    context.clearRect(0, 0, width, height);
  }
  // Adding the weighted poses gives (1 - mix) * this + mix * next, so the shared
  // body stays opaque while the old fin fades out as the new one fades in.
  context.globalAlpha = 1 - mix;
  context.drawImage(current, 0, 0);
  context.globalCompositeOperation = "lighter";
  context.globalAlpha = mix;
  context.drawImage(next, 0, 0);
  return context.canvas;
}

const mirrored = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

// A left-right mirrored copy of an image, made once.
export function mirror(image: HTMLCanvasElement) {
  let copy = mirrored.get(image);
  if (!copy) {
    copy = document.createElement("canvas");
    copy.width = image.width;
    copy.height = image.height;
    const context = get2d(copy);
    context.scale(-1, 1);
    context.drawImage(image, -image.width, 0);
    mirrored.set(image, copy);
  }
  return copy;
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
