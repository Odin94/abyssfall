import { ctx } from "../platform/canvas.ts";

// The shared card: a dark, slightly see-through slab with a single hairline of the
// speaker's accent along the top, instead of a bright outline.
export function panel(x: number, y: number, w: number, h: number, accent = "150,225,240") {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "rgba(6,12,24,0.86)");
  g.addColorStop(1, "rgba(2,5,12,0.9)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fill();
  const line = ctx.createLinearGradient(x, 0, x + w, 0);
  line.addColorStop(0, `rgba(${accent},0)`);
  line.addColorStop(0.5, `rgba(${accent},0.55)`);
  line.addColorStop(1, `rgba(${accent},0)`);
  ctx.fillStyle = line;
  ctx.fillRect(x + 24, y, w - 48, 1.5);
}

// A soft pool of darkness that text can sit in without a box around it.
export function darkPool(cx: number, cy: number, rx: number, ry: number, alpha = 0.92) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx / ry, 1);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
  g.addColorStop(0, `rgba(3,2,12,${alpha})`);
  g.addColorStop(0.55, `rgba(3,2,12,${alpha * 0.8})`);
  g.addColorStop(1, "rgba(3,2,12,0)");
  ctx.fillStyle = g;
  ctx.fillRect(-ry, -ry, ry * 2, ry * 2);
  ctx.restore();
}

export function wrapLines(text: string, maxW: number) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function wrapText(text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(" ");
  let line = "";
  for (const w of words) {
    const test = line + w + " ";
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y);
      line = w + " ";
      y += lh;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, y);
}
