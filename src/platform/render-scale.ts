import { MAZE_DEPTH } from "../game/constants.ts";
import type { Run } from "../game/types.ts";

const DIVE_PIXEL_BUDGET = 1600 * 900;
const SWARM_PIXEL_BUDGET = 1280 * 720;

export type RenderPhase = "title" | "dive" | "swarm";

// Begin before the first row so large canvases never need a burst of
// dropped frames to switch to the normal dive budget.
export function inSwarmRange(run: Run) {
  return !run.mazeDone && run.depth >= MAZE_DEPTH - 100;
}

export class RenderScale {
  private phase: RenderPhase = "title";
  private frames = 0;
  private slowFrames = 0;
  private consecutiveStalls = 0;
  private diveLimited = false;
  private swarmLimited = false;
  private native = 1;
  private dive = 1;
  private swarm = 1;
  private reducedSwarm = 1;

  get dpr() {
    if (this.phase === "swarm") return this.swarmLimited ? this.reducedSwarm : this.swarm;
    return this.diveLimited ? this.dive : this.native;
  }

  resize(width: number, height: number, deviceScale: number) {
    const pixels = width * height;
    this.native = Math.min(deviceScale, 2);
    const budget = Math.sqrt(DIVE_PIXEL_BUDGET / pixels);
    this.dive = Math.min(this.native, Math.max(1, budget));
    // During the swarm even a 1x display can exceed the frame budget.
    this.swarm = Math.min(this.native, budget);
    this.reducedSwarm = Math.min(this.native, Math.sqrt(SWARM_PIXEL_BUDGET / pixels));
  }

  update(dt: number, phase: RenderPhase) {
    if (phase !== this.phase) {
      this.phase = phase;
      this.frames = this.slowFrames = this.consecutiveStalls = 0;
      this.swarmLimited = false;
      if (phase === "title") this.diveLimited = false;
      return;
    }
    if (phase === "title" || this.dpr <= (phase === "swarm" ? this.reducedSwarm : this.dive))
      return;
    if (dt > 0.021) this.slowFrames++;
    // React within about 100 ms if the first rows drop to 30 fps.
    this.consecutiveStalls = phase === "swarm" && dt >= 0.03 ? this.consecutiveStalls + 1 : 0;
    const reduce = this.consecutiveStalls >= 3 || this.slowFrames >= 9;
    if (++this.frames < 45 && !reduce) return;
    if (reduce) {
      if (phase === "swarm") this.swarmLimited = true;
      else this.diveLimited = true;
    }
    this.frames = this.slowFrames = this.consecutiveStalls = 0;
  }
}
