import { H, W } from "../game/constants.ts";

// Cover the full range of the shake so the zoom eases out instead of jittering each frame.
export function shakeTransform(strength: number, random = Math.random) {
  const radius = strength * 12;
  const scale = 1 + (2 * radius) / H;
  const x = (random() * 2 - 1) * radius - (W / H) * radius;
  const y = (random() * 2 - 1) * radius - radius;
  return { scale, x, y };
}

export function intersectsViewport(x: number, y: number, radius: number, padding = 0): boolean {
  const extent = radius + padding;
  return x + extent > 0 && x - extent < W && y + extent > 0 && y - extent < H;
}
