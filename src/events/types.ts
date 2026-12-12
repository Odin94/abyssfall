import type { Run } from "../game/types.ts";

export interface LightCut {
  x: number;
  y: number;
  r: number;
  strength: number;
}

// A self-contained special event that runs at a set depth. While it runs, the depth
// counter holds, air does not drain and nothing else spawns.
export interface SpecialEvent {
  id: string;
  title: string;
  instructions: string;
  depth: number;
  start(run: Run): void;
  // Returns true once the event is over.
  update(run: Run, dt: number, scroll: number): boolean;
  // Keeps the scene moving behind a death sequence, without doing any more harm.
  settle?(run: Run, dt: number): void;
  // Undoes anything the event changed outside its own state.
  stop?(run: Run): void;
  // Drawn after the trench walls, under the darkness.
  drawWorld?(run: Run): void;
  // Holes the event cuts into the darkness.
  lights?(run: Run): LightCut[];
  // Drawn over the darkness.
  drawLit?(run: Run): void;
  // Its title and captions.
  drawText?(run: Run): void;
  // The touch caption.
  notice?(run: Run): { heading: string; detail: string } | null;
}
