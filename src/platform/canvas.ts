import { RenderScale, type RenderPhase } from "./render-scale.ts";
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

const scale = new RenderScale();

export function updateRenderScale(dt: number, phase: RenderPhase) {
  const previous = scale.dpr;
  scale.update(dt, phase);
  if (scale.dpr !== previous) resize();
}

function resize() {
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  scale.resize(cw, ch, window.devicePixelRatio || 1);
  const dpr = scale.dpr;
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  const s = Math.min(cw / W, ch / H);
  viewport.viewScale = s * dpr;
  viewport.offX = ((cw - W * s) / 2) * dpr;
  viewport.offY = ((ch - H * s) / 2) * dpr;
}
new ResizeObserver(resize).observe(canvas);
resize();
