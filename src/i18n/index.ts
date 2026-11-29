import { german } from "./de.ts";

const storageKey = "abyssal-language";
export let language: "en" | "de" = "en";
let numberFormat = new Intl.NumberFormat("en");

try {
  if (localStorage.getItem(storageKey) === "de") language = "de";
} catch {
  // Language selection still works when storage is unavailable.
}

function applyLanguage() {
  numberFormat = new Intl.NumberFormat(language);
  if (typeof document !== "undefined") document.documentElement.lang = language;
}
applyLanguage();

export function toggleLanguage() {
  language = language === "en" ? "de" : "en";
  applyLanguage();
  try {
    localStorage.setItem(storageKey, language);
  } catch {
    // Keep the in-memory selection.
  }
}

export function t(source: string, values?: Record<string, string | number>) {
  const translated = language === "de" && Object.hasOwn(german, source) ? german[source] : source;
  return values
    ? translated.replace(/\{(\w+)\}/g, (token, key) => String(values[key] ?? token))
    : translated;
}

export function number(value: number) {
  return numberFormat.format(value);
}
