import { ANIMAL_DEFS, ANIMAL_IDS } from "../game/animals.ts";
import { OCTO_SPEECH } from "../game/content.ts";
import { progression } from "../game/progression.ts";
import { game } from "../game/state.ts";
import type { EndingKind, Milestone, Run } from "../game/types.ts";
import { number, t } from "../i18n/index.ts";

export const mission = "Reach the floor of the Mariana Trench — 10,935 m.";
export const diary =
  "“A mysterious voice has been haunting my dreams. It has been calling me to the bottom of the Mariana Trench to save our world.”";

export function recordText() {
  return t("Best: {depth} m   ·   XP: {xp}", {
    depth: number(progression.meta.best),
    xp: number(progression.meta.xp),
  });
}

export function milestoneDepth(m: Milestone) {
  return m.label ? t(m.label) : `${number(m.d)} m`;
}

export function sightingText(id: NonNullable<Run["fact"]>["id"]) {
  if (id === "anglerfish") return t("This is an anglerfish. It wants to be your friend.");
  if (id === "eel")
    return t(
      "What is this? This creature has never been recorded by scientists. I hope it is not dangerous.",
    );
  return t(ANIMAL_DEFS[id].fact);
}

export function quizDialogue(quiz: NonNullable<Run["quiz"]>) {
  if (quiz.stage === "speech") return t(OCTO_SPEECH[quiz.page]);
  const question = quiz.questions[quiz.qi];
  return t("“Wrong. {fact}”", { fact: t(question.fact) });
}

const ENDING_TITLES: Record<EndingKind, string> = {
  octopus: "Found Wanting",
  beast: "Swallowed Whole",
  air: "The Last Breath",
  ended: "Dive Ended",
  win: "The Octopus Is Impressed",
};

// The line that surfaces at the end of each closing sequence.
export const SEQUENCE_LINES: Partial<Record<EndingKind, string>> = {
  octopus: "“I asked for devotion. You brought guesses.”",
  beast: "Something was waiting at the bottom.",
  air: "Your last breath rose without you.",
};

function endingKind(): EndingKind {
  return game.ending?.kind ?? (game.mode === "win" ? "win" : "air");
}

export function resultTitle() {
  return t(ENDING_TITLES[endingKind()]);
}

export function resultEpitaph(run: Run) {
  const kind = endingKind();
  if (kind === "win") {
    return t("You showed appreciation for the deep. The octopus will help save your world.");
  }
  if (kind === "octopus") {
    return t("You reached the floor of the world, and failed its keeper on question {number}.", {
      number: (run.quiz?.qi ?? 0) + 1,
    });
  }
  if (kind === "ended") return t("You signalled the boat and left the deep to its secrets.");
  return t(SEQUENCE_LINES[kind] ?? "");
}

export function resultDetails(run: Run) {
  return game.mode === "win"
    ? ""
    : t("You {cause} at {depth} m.", {
        cause: t(run.cause),
        depth: number(Math.floor(run.depth)),
      });
}

export function resultEyebrow(run: Run) {
  return run.practice
    ? t("PRACTICE RUN")
    : t("DIVE LOG · NO. {number}", { number: progression.meta.dives ?? 1 });
}

// XP lines for the dive log: what the dive earned and why.
export function resultRows(run: Run) {
  if (run.practice) return [];
  const rows = [{ label: t("Time in the deep"), xp: Math.floor(run.timeXp) }];
  const favour = game.mode === "win" ? 500 : 0;
  if (favour) rows.push({ label: t("The octopus’s favour"), xp: favour });
  if (run.bonusXp - favour > 0) {
    rows.push({ label: t("Discoveries and trials"), xp: run.bonusXp - favour });
  }
  return rows;
}

export function recordLine(run: Run) {
  if (run.practice) return t("Practice run · no XP awarded");
  const depth = Math.floor(run.depth);
  if (run.prevBest <= 0) return t("Your first logged dive");
  if (depth > run.prevBest) {
    return t("New record · {depth} m deeper than ever before", {
      depth: number(depth - run.prevBest),
    });
  }
  if (depth < run.prevBest) {
    return t("{depth} m short of your record", { depth: number(run.prevBest - depth) });
  }
  return t("Level with your record");
}

export function sightingsLine(run: Run) {
  return t("Creatures sighted · {seen} of {total}", {
    seen: Object.keys(run.seenAnimals).length,
    total: ANIMAL_IDS.length + 2,
  });
}
