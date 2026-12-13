import type { QuizStyle } from "./types.ts";

const storageKey = "abyssal-quiz-style-v2";
export const QUIZ_STYLES: QuizStyle[] = ["swim", "pool"];
export const QUIZ_STYLE_NAMES: Record<QuizStyle, string> = {
  swim: "Swim",
  pool: "Pool",
};

export const settings: { quizStyle: QuizStyle } = { quizStyle: "swim" };

try {
  const saved = localStorage.getItem(storageKey);
  if (saved && (QUIZ_STYLES as string[]).includes(saved)) settings.quizStyle = saved as QuizStyle;
} catch {
  // The default style is used when storage is unavailable.
}

export function setQuizStyle(style: QuizStyle) {
  settings.quizStyle = style;
  try {
    localStorage.setItem(storageKey, style);
  } catch {
    // Keep the in-memory choice.
  }
}
