import { H, W } from "../game/constants.ts";

export function intersectsViewport(x: number, y: number, radius: number, padding = 0): boolean {
  const extent = radius + padding;
  return x + extent > 0 && x - extent < W && y + extent > 0 && y - extent < H;
}
