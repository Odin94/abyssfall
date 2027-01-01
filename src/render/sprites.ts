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
  }
  return mixInto(context, current, next, mix);
}

export function mixInto(
  context: CanvasRenderingContext2D,
  current: CanvasImageSource,
  next: CanvasImageSource,
  mix: number,
) {
  const { width, height } = context.canvas;
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;
  context.clearRect(0, 0, width, height);
  // Adding the weighted poses gives (1 - mix) * this + mix * next, so the shared
  // body stays opaque while the old fin fades out as the new one fades in.
  context.globalAlpha = 1 - mix;
  context.drawImage(current, 0, 0, width, height);
  context.globalCompositeOperation = "lighter";
  context.globalAlpha = mix;
  context.drawImage(next, 0, 0, width, height);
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

// The giant octopus, from a single still picture, made to move a little: its arms
// sway in slow waves that grow towards their tips while the head (around HEAD in
// the picture) stays put. It is drawn in thin vertical strips nudged up and down,
// then in thin horizontal strips nudged sideways, so the arms bend rather than slide.
const OCTOPUS_HEAD = { x: 0.58, y: 0.27 };
const octopusWarp = document.createElement("canvas");
let redOctopusImage: HTMLCanvasElement | null = null;

// The octopus picture flushed red, the way an angry octopus changes colour. Only the hue
// changes, so its shadows stay dark. Made once, since colour blends are slow per frame.
export function redOctopus() {
  const im = IMG.octopus;
  if (!redOctopusImage && im.complete && im.naturalWidth) {
    const c = document.createElement("canvas");
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    const g = c.getContext("2d");
    if (!g) return null;
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = "color";
    g.fillStyle = "rgb(165,16,33)";
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(im, 0, 0);
    redOctopusImage = c;
  }
  return redOctopusImage;
}

// `flush` (0 to 1) blends in the red octopus without changing how it moves.
export function drawOctopus(x: number, y: number, w: number, t: number, rot = 0, flush = 0) {
  const im = IMG.octopus;
  if (!im.complete || !im.naturalWidth) {
    drawSprite(im, x, y, w, rot);
    return;
  }
  const h = (w * im.naturalHeight) / im.naturalWidth;
  const cw = Math.ceil(w);
  const ch = Math.ceil(h);
  const pad = Math.ceil(h * 0.06);
  if (octopusWarp.width !== cw + 2 * pad || octopusWarp.height !== ch + 2 * pad) {
    octopusWarp.width = cw + 2 * pad;
    octopusWarp.height = ch + 2 * pad;
  }
  const g = octopusWarp.getContext("2d");
  if (!g) return;
  g.clearRect(0, 0, octopusWarp.width, octopusWarp.height);
  // Up and down: columns further from the head sway more, each a little later.
  const strip = 6;
  const sx = im.naturalWidth / w;
  const red = flush > 0 ? redOctopus() : null;
  const layers: [CanvasImageSource, number][] = [[im, 1]];
  if (red) layers.push([red, Math.min(1, flush)]);
  for (const [picture, alpha] of layers) {
    g.globalAlpha = alpha;
    for (let px = 0; px < w; px += strip) {
      const u = (px + strip / 2) / w - OCTOPUS_HEAD.x;
      const reach = Math.min(1, Math.abs(u) / 0.42);
      const dy =
        Math.sin(t * 1.25 - Math.abs(u) * 7 + (u < 0 ? 0 : 1.7)) * h * 0.035 * reach ** 1.4;
      g.drawImage(
        picture,
        px * sx,
        0,
        (strip + 1) * sx,
        im.naturalHeight,
        pad + px,
        pad + dy,
        strip + 1,
        h,
      );
    }
  }
  g.globalAlpha = 1;
  const source = octopusWarp;
  // Sideways: rows further below or above the head sway more.
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  for (let py = 0; py < octopusWarp.height; py += strip) {
    const v = (py - pad + strip / 2) / h - OCTOPUS_HEAD.y;
    const reach = Math.min(1, Math.abs(v) / 0.7);
    const dx = Math.sin(t * 0.95 - Math.abs(v) * 6) * w * 0.012 * reach ** 1.2;
    ctx.drawImage(
      source,
      0,
      py,
      octopusWarp.width,
      strip + 1,
      -octopusWarp.width / 2 + dx,
      -octopusWarp.height / 2 + py,
      octopusWarp.width,
      strip + 1,
    );
  }
  ctx.restore();
}

// A creature with no swim cycle of its own (the abyss beast) brought to life by
// drawing it in thin horizontal bands, each pushed sideways by a slow wave that runs
// down its body, while it gently swells and shrinks as if breathing.
export function drawRippling(im: HTMLImageElement, x: number, y: number, w: number, t: number) {
  if (!im.complete || !im.naturalWidth) {
    drawSprite(im, x, y, w);
    return;
  }
  const breath = 1 + Math.sin(t * 1.7) * 0.025;
  const dw = w * breath;
  const dh = ((w * im.naturalHeight) / im.naturalWidth) * (2 - breath);
  const bands = 48;
  const sh = im.naturalHeight / bands;
  const bh = dh / bands;
  for (let i = 0; i < bands; i++) {
    const f = i / bands;
    // Stronger towards the tail end of the picture, still near the head.
    const sway = Math.sin(t * 2.4 - f * 7) * dw * 0.018 * (0.3 + f);
    ctx.drawImage(
      im,
      0,
      i * sh,
      im.naturalWidth,
      sh + 1,
      x - dw / 2 + sway,
      y - dh / 2 + i * bh,
      dw,
      bh + 1,
    );
  }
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
