import { ANIMAL_DEFS, ANIMAL_IDS, type AnimalId } from "../game/animals.ts";
import { ANIMAL_SHEETS } from "../game/animal-sheets.ts";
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

for (const id of ANIMAL_IDS) {
  const def = ANIMAL_DEFS[id];
  const image = loadImage(def.src);
  image.addEventListener("load", () => {
    try {
      animalFrames[id] = sliceAnimalGrid(image, def);
    } catch {
      animalFrames[id] = [];
    }
  });
}

// The unknown eel that hurts the diver, facing right (also made in the animal viewer).
export let eelFrames: HTMLCanvasElement[] = [];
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
