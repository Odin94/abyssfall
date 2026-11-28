import type { Point } from "./types.ts";

export function inRect(p: Point | null, x: number, y: number, w: number, h: number) {
  return p !== null && p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
}
export function easeOutBack(p: number) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2;
}
export function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}
export function safeGradientOffset(v: number) {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// Compact without allocating a replacement array, keeping the original draw/update order.
export function retain<T>(items: T[], keep: (item: T) => boolean) {
  let next = 0;
  for (const item of items) {
    if (keep(item)) items[next++] = item;
  }
  items.length = next;
}
