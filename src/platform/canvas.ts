import { H, W } from "../game/constants.ts";
export const viewport = { viewScale: 1, offX: 0, offY: 0 };

const container = document.getElementById("game-container");
if (!container) throw new Error("Missing game container");
const gameContainer = container;

export function get2d(canvas: HTMLCanvasElement, settings?: CanvasRenderingContext2DSettings) {
  const context = canvas.getContext("2d", settings);
  if (!context) throw new Error("Canvas 2D is unavailable");
  return context;
}
export const canvas = document.createElement("canvas");
gameContainer.appendChild(canvas);
export const ctx = get2d(canvas, { alpha: false });

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = gameContainer.clientWidth;
  const ch = gameContainer.clientHeight;
  canvas.width = cw * dpr;
  canvas.height = ch * dpr;
  canvas.style.width = cw + "px";
  canvas.style.height = ch + "px";
  const s = Math.min(cw / W, ch / H);
  viewport.viewScale = s * dpr;
  viewport.offX = ((cw - W * s) / 2) * dpr;
  viewport.offY = ((ch - H * s) / 2) * dpr;
}
window.addEventListener("resize", resize);
resize();
