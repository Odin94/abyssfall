import { BOTTOM, PX } from "./constants.ts";

export interface Beast {
  depth: number;
  initialGap: number;
  eat: number;
}

export function wakeBeast(diverDepth: number): Beast {
  return { depth: BOTTOM, initialGap: BOTTOM - diverDepth, eat: -1 };
}

export function beastGap(beast: Beast, diverDepth: number) {
  return Math.max(0, beast.depth - diverDepth);
}

export function advanceBeast(beast: Beast, diverDepth: number, dt: number) {
  const gap = beastGap(beast, diverDepth);
  if (gap === 0) return true;

  // Keep the final rush, using the real separation from the diver.
  const cruiseSpeed = beast.initialGap / (28 / 1.5);
  const speed = gap * PX < 1400 ? Math.max(cruiseSpeed, 750) : cruiseSpeed;
  beast.depth = Math.max(diverDepth, beast.depth - speed * dt);
  return beast.depth === diverDepth;
}
