import type { MetaProgress } from "./types.ts";
export const progression: { meta: MetaProgress } = { meta: { xp: 0, best: 0, lv: {} } };

export const META_DEFS = [
  { id: "air", name: "Bigger Tank", desc: "+45 max air", max: 5 },
  { id: "fins", name: "Fins", desc: "+15% steering", max: 4 },
  { id: "dash", name: "Jet Kick", desc: "-12% dash cooldown", max: 4 },
  { id: "lamp", name: "Headlamp", desc: "+120 light radius", max: 5 },
  { id: "calm", name: "Calm Breath", desc: "-12% disturbance", max: 4 },
  { id: "weight", name: "Lead Weights", desc: "+20% sinking speed", max: 5 },
] as const;
try {
  const raw = localStorage.getItem("abyssal-meta");
  const saved = raw ? JSON.parse(raw) : null;
  if (saved) {
    progression.meta = saved;
  }
} catch {
  // ignore
}
export function saveMeta() {
  try {
    localStorage.setItem("abyssal-meta", JSON.stringify(progression.meta));
  } catch {
    // Embedded games may only be able to keep progress in memory.
  }
}
export function lvl(id: (typeof META_DEFS)[number]["id"]) {
  return progression.meta.lv[id] || 0;
}
export function metaCost(id: (typeof META_DEFS)[number]["id"]) {
  return 60 * (lvl(id) + 1);
}
