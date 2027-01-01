import { H, W } from "../game/constants.ts";
export const landscape = window.matchMedia("(orientation: landscape)");
export const viewport = { viewScale: 1, offX: 0, offY: 0 };

const container = document.getElementById("game-container");
if (!container) throw new Error("Missing game container");
export const gameContainer = container;

export function get2d(canvas: HTMLCanvasElement, settings?: CanvasRenderingContext2DSettings) {
  const context = canvas.getContext("2d", settings);
  if (!context) throw new Error("Canvas 2D is unavailable");
  return context;
}
export const canvas = document.createElement("canvas");
gameContainer.appendChild(canvas);
export const ctx = get2d(canvas, { alpha: false });

const DIVE_PIXEL_BUDGET = 1600 * 900;
let limited = false;
let canReduce = false;
let frames = 0;
let slowFrames = 0;

export function updateRenderScale(dt: number, title: boolean) {
  if (title) {
    frames = slowFrames = 0;
    if (limited) {
      limited = false;
      resize();
    }
    return;
  }
  if (!canReduce) return;
  if (dt > 0.021) slowFrames++;
  // Once the slow-frame threshold is met, the rest of the window cannot change the decision.
  if (++frames < 45 && slowFrames < 9) return;
  if (slowFrames >= 9) {
    limited = true;
    resize();
  }
  frames = slowFrames = 0;
}

function resize() {
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  const nativeDpr = Math.min(window.devicePixelRatio || 1, 2);
  const reducedDpr = Math.max(1, Math.sqrt(DIVE_PIXEL_BUDGET / (cw * ch)));
  canReduce = !limited && reducedDpr < nativeDpr;
  const dpr = limited ? Math.min(nativeDpr, reducedDpr) : nativeDpr;
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  const s = Math.min(cw / W, ch / H);
  viewport.viewScale = s * dpr;
  viewport.offX = ((cw - W * s) / 2) * dpr;
  viewport.offY = ((ch - H * s) / 2) * dpr;
}
new ResizeObserver(resize).observe(canvas);
resize();
