import type { Run } from "../game/types.ts";
import { falseLights } from "./false-lights.ts";
import { trenchQuake } from "./trench-quake.ts";
import type { SpecialEvent } from "./types.ts";

// Extra special events. To drop one, delete its line here and its file.
export const EXTRA_EVENTS: SpecialEvent[] = [falseLights, trenchQuake];

export function activeExtra(run: Run) {
  return run.activeEvent ? EXTRA_EVENTS.find((e) => e.id === run.activeEvent) : undefined;
}

// Starts an event once its depth is reached and runs it until it reports it is over.
export function updateExtraEvents(run: Run, dt: number, scroll: number, canStart: boolean) {
  let event = activeExtra(run);
  if (!event && canStart) {
    event = EXTRA_EVENTS.find((e) => !run.eventsDone[e.id] && run.depth >= e.depth);
    if (event) {
      run.activeEvent = event.id;
      event.start(run);
    }
  }
  if (event && event.update(run, dt, scroll)) {
    event.stop?.(run);
    run.activeEvent = null;
    run.eventsDone[event.id] = true;
    delete run.eventState[event.id];
  }
}

export function settleExtraEvents(run: Run, dt: number) {
  activeExtra(run)?.settle?.(run, dt);
}

export function stopExtraEvents(run: Run | null) {
  for (const event of EXTRA_EVENTS) if (run) event.stop?.(run);
}
