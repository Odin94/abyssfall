import { ANIMAL_DEFS, ANIMAL_IDS, type AnimalId } from "../game/animals.ts";
import { ANIMAL_SHEETS } from "../game/animal-sheets.ts";
import type { Sighting } from "../game/types.ts";
import { get2d } from "../platform/canvas.ts";
import { loadImage } from "./urls.ts";
import { sliceAnglerSheet, sliceAnimalGrid, type AnglerFrame } from "./sprite-sheets.ts";

export const IMG = {
  diver: loadImage("diver.webp"),
  jelly: loadImage("jelly.webp"),
  angler: loadImage("angler.webp"),
  rock: loadImage("rock.webp"),
  pearl: loadImage("pearl.webp"),
  beast: loadImage("abyss-beast.webp"),
  octopus: loadImage("giant-octopus-dark.webp"),
  boat: loadImage("boat.webp"),
  diverIdle: loadImage("diver-idle.webp"),
  wall: loadImage("trench-wall.webp"),
};

const anglerSheet = loadImage("new_assets/Meshy_AI_detailed_spaced_anglerfish_turnaround.png");
export let anglerFrames: AnglerFrame[] = [];
anglerSheet.addEventListener("load", () => {
  anglerFrames = sliceAnglerSheet(anglerSheet);
});

// ---------- deep-sea animals ----------
// Each sheet already holds the finished swim cycle (see the animal viewer).
export const animalFrames: Partial<Record<AnimalId, HTMLCanvasElement[]>> = {};

function brightenCombs(frame: HTMLCanvasElement) {
  const ctx = get2d(frame);
  const pixels = ctx.getImageData(0, 0, frame.width, frame.height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i],
      g = d[i + 1],
      b = d[i + 2];
    const high = Math.max(r, g, b);
    const low = Math.min(r, g, b);
    const strength = Math.min(1, (high - low) / 60) * Math.max(0, (high - 95) / 110);
    const mid = (high + low) / 2;
    d[i] += strength * (40 + (r - mid) * 4);
    d[i + 1] += strength * (40 + (g - mid) * 4);
    d[i + 2] += strength * (40 + (b - mid) * 4);
  }
  ctx.putImageData(pixels, 0, 0);
}

for (const id of ANIMAL_IDS) {
  const def = ANIMAL_DEFS[id];
  const image = loadImage(def.src);
  image.addEventListener("load", () => {
    try {
      const frames = sliceAnimalGrid(image, def);
      if (id === "comb") frames.forEach(brightenCombs);
      animalFrames[id] = frames;
    } catch {
      animalFrames[id] = [];
    }
  });
}

// The unknown eel that hurts the diver, facing right (also made in the animal viewer).
export let eelFrames: HTMLCanvasElement[] = [];
export function sightingReady(id: Sighting) {
  if (id === "anglerfish") return anglerFrames.length > 0 || IMG.angler.naturalWidth > 0;
  if (id === "eel") return eelFrames.length > 0;
  return !!animalFrames[id]?.length;
}

const eelSheet = loadImage("animals/eel.webp");
eelSheet.addEventListener("load", () => {
  eelFrames = sliceAnimalGrid(eelSheet, ANIMAL_SHEETS.eel);
});

// Clockwise from right, using the closest clean pose for each heading.
export const ANGLER_FRONT = [0, 27];
export const ANGLER_HEADINGS: { index: number; flip?: boolean }[] = [
  { index: 6 },
  { index: 4 },
  { index: 3 },
  { index: 2 },
  { index: 0 },
  { index: 2, flip: true },
  { index: 3, flip: true },
  { index: 4, flip: true },
  { index: 6, flip: true },
  { index: 7 },
  { index: 8 },
  { index: 9 },
  { index: 10 },
  { index: 14 },
  { index: 16 },
  { index: 17 },
];
