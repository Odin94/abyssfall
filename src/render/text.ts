import { clamp01 } from "../game/math.ts";
import { ctx } from "../platform/canvas.ts";
import { wrapLines } from "./ui.ts";

// One accent per voice: cyan for the narrator, violet for the octopus,
// red only for danger and gold only for rewards.
export const INK = {
  bone: "#eaf2ff",
  muted: "rgba(200,220,240,0.62)",
  faint: "rgba(200,220,240,0.38)",
  narrator: "#bfeaf4",
  octopus: "#d4b8ff",
  danger: "#ff5a68",
  reward: "#ffd98a",
  safe: "#9df5cf",
};

// Width of the column that captions centred near the top may use. It keeps clear of the
// depth readout on the left and the creature camera on the right.
export const CAPTION_W = 880;

const STAGGER = 0.028;
const RISE = 10;
const FADE = 0.38;

const advances = new Map<string, number[]>();

// Where each letter starts, measured once per font and text.
function letterOffsets(text: string) {
  const key = ctx.font + "\u0000" + text;
  let offsets = advances.get(key);
  if (!offsets) {
    offsets = [];
    let prefix = "";
    for (const ch of text) {
      offsets.push(ctx.measureText(prefix).width);
      prefix += ch;
    }
    if (advances.size > 400) advances.clear();
    advances.set(key, offsets);
  }
  return offsets;
}

// How long a line takes to surface completely.
export function surfaceTime(text: string, stagger = STAGGER) {
  return [...text].length * stagger + FADE;
}

// Draws text whose letters fade in and rise into place one after another, like
// something surfacing out of the dark. `age` is seconds since the line appeared.
export function surfaceText(
  text: string,
  x: number,
  y: number,
  age: number,
  stagger = STAGGER,
  firstLetter = 0,
) {
  const chars = [...text];
  if (age >= (firstLetter + chars.length) * stagger + FADE) {
    ctx.fillText(text, x, y);
    return;
  }
  if (age <= firstLetter * stagger) return;
  const width = ctx.measureText(text).width;
  const align = ctx.textAlign;
  const left =
    align === "center" ? x - width / 2 : align === "right" || align === "end" ? x - width : x;
  const offsets = letterOffsets(text);
  const base = ctx.globalAlpha;
  ctx.textAlign = "left";
  chars.forEach((ch, i) => {
    const k = clamp01((age - (firstLetter + i) * stagger) / FADE);
    if (k <= 0 || ch === " ") return;
    const e = 1 - (1 - k) ** 3;
    ctx.globalAlpha = base * e;
    ctx.fillText(ch, left + offsets[i], y + (1 - e) * RISE);
  });
  ctx.globalAlpha = base;
  ctx.textAlign = align;
}

// Wraps text to a width and lets it surface line after line. Returns the line count.
export function surfaceWrapped(
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineHeight: number,
  age: number,
  stagger = STAGGER,
) {
  const lines = wrapLines(text, maxW);
  let first = 0;
  lines.forEach((line, i) => {
    surfaceText(line, x, y + i * lineHeight, age, stagger, first);
    first += [...line].length + 1;
  });
  return lines.length;
}

// Small capitals with wide tracking, for labels such as speaker names.
export function trackedText(text: string, x: number, y: number, spacing: number) {
  const supported = "letterSpacing" in ctx;
  if (!supported) {
    ctx.fillText(text, x, y);
    return;
  }
  const before = ctx.letterSpacing;
  ctx.letterSpacing = `${spacing}px`;
  // Trailing tracking would push centred text left by half a letter space.
  const shift = ctx.textAlign === "center" ? spacing / 2 : 0;
  ctx.fillText(text, x + shift, y);
  // Chrome can report "" here, which it then refuses as a value.
  ctx.letterSpacing = before || "0px";
}

// Sets a font, shrinking it until the text fits in maxW.
export function fitFont(text: string, style: string, size: number, family: string, maxW: number) {
  ctx.font = `${style} ${size}px ${family}`;
  const w = ctx.measureText(text).width;
  if (w > maxW) ctx.font = `${style} ${Math.floor((size * maxW) / w)}px ${family}`;
}
