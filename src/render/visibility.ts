import { H, W } from "../game/constants.ts";
import { clamp01 } from "../game/math.ts";

// Keep play and input in 16:9 coordinates. Desktop can show more scenery on either side.
export const scene = { left: 0, right: W, width: W };

export function setSceneBounds(offX: number, viewScale: number, touch: boolean) {
  // Even margins keep the half-resolution light mask aligned with the stage.
  const margin = touch || viewScale <= 0 ? 0 : 2 * Math.ceil(Math.max(0, offX) / (2 * viewScale));
  scene.left = -margin;
  scene.right = W + margin;
  scene.width = W + 2 * margin;
}

// The stage clip stays fixed while the camera moves the flakes.
export function frostEdgeFade(x: number, shake?: ReturnType<typeof shakeTransform>) {
  const scale = shake?.scale ?? 1;
  const left = x * scale + (shake?.x ?? 0);
  const distance = Math.min(left - scene.left, scene.right - (left + 2 * scale));
  return clamp01((distance - 6) / 24);
}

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
  return x + extent > scene.left && x - extent < scene.right && y + extent > 0 && y - extent < H;
}
