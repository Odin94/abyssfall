import type { QuizStyle } from "./types.ts";

const storageKey = "abyssal-quiz-style";
export const QUIZ_STYLES: QuizStyle[] = ["pool", "pearls", "subtitles", "swim"];
export const QUIZ_STYLE_NAMES: Record<QuizStyle, string> = {
  pool: "Pool",
  pearls: "Pearls",
  subtitles: "Subtitles",
  swim: "Swim",
};

export const settings: { quizStyle: QuizStyle } = { quizStyle: "pool" };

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
