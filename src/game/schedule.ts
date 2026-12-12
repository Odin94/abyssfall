import { EXTRA_EVENTS } from "../events/index.ts";
import { DARK_GAME_DEPTH, MAZE_DEPTH } from "./constants.ts";
import type { Run } from "./types.ts";

export interface ScheduledEvent {
  id: string;
  title: string;
  depth: number;
  done(run: Run): boolean;
}

// Every special event on the way down, in depth order.
export const SCHEDULE: ScheduledEvent[] = [
  { id: "dark", title: "Darkness trial", depth: DARK_GAME_DEPTH, done: (r: Run) => r.darkDone },
  { id: "maze", title: "Comb Jelly Swarm", depth: MAZE_DEPTH, done: (r: Run) => r.mazeDone },
  ...EXTRA_EVENTS.map((e) => ({
    id: e.id,
    title: e.title,
    depth: e.depth,
    done: (r: Run) => !!r.eventsDone[e.id],
  })),
].sort((a, b) => a.depth - b.depth);

export function upcomingEvent(run: Run) {
  return SCHEDULE.find((e) => !e.done(run) && run.depth < e.depth);
}

export function markDone(run: Run, id: string) {
  if (id === "dark") run.darkDone = true;
  else if (id === "maze") run.mazeDone = true;
  else run.eventsDone[id] = true;
}
