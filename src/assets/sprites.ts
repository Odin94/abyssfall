import { ANIMAL_DEFS, ANIMAL_IDS, type AnimalId } from "../game/animals.ts";
import { loadImage } from "./urls.ts";
import { sliceAnglerSheet, sliceAnimalSheet, type AnglerFrame } from "./sprite-sheets.ts";

export const IMG = {
  diver: loadImage("diver.webp"),
  jelly: loadImage("jelly.webp"),
  angler: loadImage("angler.webp"),
  eel: loadImage("eel.webp"),
  rock: loadImage("rock.webp"),
  pearl: loadImage("pearl.webp"),
  beast: loadImage("abyss-beast.webp"),
  octopus: loadImage("giant-octopus.webp"),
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
export const animalFrames: Partial<Record<AnimalId, HTMLCanvasElement[]>> = {};

for (const id of ANIMAL_IDS) {
  const def = ANIMAL_DEFS[id];
  const image = loadImage(def.src);
  image.addEventListener("load", () => {
    try {
      const frames = sliceAnimalSheet(image, def);
      animalFrames[id] = "sequence" in def ? def.sequence.map((index) => frames[index]) : frames;
    } catch {
      animalFrames[id] = [];
    }
  });
}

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
