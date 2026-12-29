import assert from "node:assert/strict";
import test from "node:test";
import { ANIMAL_DEFS } from "../src/game/animals.ts";
import {
  CUTEST_FACT,
  CUTEST_QUESTION,
  DARK_END_LINE,
  DARK_INTRO_LINE,
  DARK_MISS_LINE,
  DARK_LANE_CALLS,
  MILESTONES,
  OCTO_SPEECH,
  POWERS,
  QUIZ_BANK,
  QUIZ_FACTS,
  RIDDLES,
  TITANIC_POWERS,
} from "../src/game/content.ts";
import { META_DEFS } from "../src/game/progression.ts";
import { german } from "../src/i18n/de.ts";
import { language, t, toggleLanguage } from "../src/i18n/index.ts";

test("German covers the game content used in the dive and the final quiz", () => {
  const unchanged = new Set(["200 m", "50 m", "Ahmed Gabr", "James Cameron", "Jacques Cousteau"]);
  const messages = [
    ...MILESTONES.flatMap(({ title, label, facts }) => [
      title,
      ...facts,
      ...(label ? [label] : []),
    ]),
    ...Object.values(ANIMAL_DEFS).map(({ fact }) => fact),
    ...[...META_DEFS, ...POWERS, ...TITANIC_POWERS].flatMap(({ name, desc }) => [name, desc]),
    ...QUIZ_BANK.flatMap(([, question, ...answers]) => [question, ...answers]),
    ...Object.values(QUIZ_FACTS).filter((fact) => fact !== undefined),
    CUTEST_QUESTION,
    CUTEST_FACT,
    ...RIDDLES.flatMap(({ q, a }) => [q, ...a]),
    ...OCTO_SPEECH,
    DARK_END_LINE,
    DARK_INTRO_LINE,
    DARK_MISS_LINE,
    ...DARK_LANE_CALLS,
  ];
  for (const message of messages) {
    if (unchanged.has(message) || /^\d{4}$/.test(message)) continue;
    assert.ok(Object.hasOwn(german, message), `Missing German translation for "${message}"`);
  }
});

test("every final quiz question has an explanation for a wrong answer", () => {
  for (const [source] of QUIZ_BANK) {
    assert.ok(QUIZ_FACTS[source], `Missing explanation for quiz question "${source}"`);
  }
});

test("German can reorder placeholders and English remains the default", () => {
  const template = "You {cause} at {depth} m.";
  assert.equal(language, "en");
  assert.equal(
    t(template, { cause: t("ran out of air"), depth: 100 }),
    "You ran out of air at 100 m.",
  );
  toggleLanguage();
  try {
    assert.equal(
      t(template, { cause: t("ran out of air"), depth: 100 }),
      "In 100 m Tiefe ging dir die Luft aus.",
    );
    assert.equal(t("Ahmed Gabr"), "Ahmed Gabr");
  } finally {
    toggleLanguage();
  }
});
