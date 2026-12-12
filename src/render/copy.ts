import { ANIMAL_DEFS } from "../game/animals.ts";
import { OCTO_SPEECH } from "../game/content.ts";
import { progression } from "../game/progression.ts";
import { game } from "../game/state.ts";
import type { Milestone, Run } from "../game/types.ts";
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
  return t("The correct answer is “{answer}.”", { answer: t(question.opts[question.c]) });
}

export function resultTitle() {
  return t(game.mode === "win" ? "The octopus is impressed!" : "The deep claims you");
}

export function resultDetails(run: Run) {
  return game.mode === "win"
    ? t("You showed appreciation for the deep. The octopus will help save your world. +500 XP")
    : t("You {cause} at {depth} m.", {
        cause: t(run.cause),
        depth: number(Math.floor(run.depth)),
      });
}
