import { activeExtra } from "../events/index.ts";
import type { Run } from "./types.ts";

// Whether a centred caption is on screen: a milestone banner, an event's title and
// instructions, or a call from the darkness trial.
export function captionShowing(run: Run) {
  return (
    !!run.narration ||
    (!!run.maze && run.maze.textT > 0) ||
    (!!run.dark && run.dark.textT > 0) ||
    !!activeExtra(run)?.notice?.(run)
  );
}
