import { ANIMAL_SHEETS } from "./animal-sheets.ts";

// The diver is drawn 120 px tall and stands for a 1.8 m person.
const DIVER_PX = 120;
const DIVER_M = 1.8;

// Screen size of an animal's longest side for its real length in metres, measured
// against the diver. Both ends are compressed: a 16 m sperm whale still leaves room
// to swim past, and a 4 cm amphipod stays visible. The real order is always kept.
function displaySize(lengthM: number) {
  const ratio = lengthM / DIVER_M;
  return Math.round(DIVER_PX * ratio ** (ratio > 1 ? 0.75 : 0.1));
}

// Screen speed in px/s for a real cruising speed in m/s. Like the sizes it is
// compressed: an orca is still the fastest and a comb jelly the slowest, but the
// orca does not streak past and the comb jelly still visibly moves.
export function swimSpeed(metresPerSecond: number) {
  return Math.round(65 * (metresPerSecond / 0.3) ** 0.5);
}

// Layout and frame rate of an animal's sheet, as the animal viewer saved it.
function sheet(id: keyof typeof ANIMAL_SHEETS) {
  const { cols, rows, frames, beat } = ANIMAL_SHEETS[id];
  return { cols, rows, frames, fps: frames / beat };
}

// Swim cycles made in the animal viewer (/viewer.html) from the 16-pose Meshy sheets
// in meshy/: each pose is cut out and held in place on one part of the animal, the
// poses chosen and ordered there play with in-betweens bent along the body (or with
// morphed outlines for animals that paddle or pulse), at the speed chosen there.
// Frames are cross-faded as they play. `length` is a typical adult's length in
// metres, `speed` its usual cruising speed in m/s.
export const ANIMAL_DEFS = {
  orca: {
    src: "animals/orca.webp",
    ...sheet("orca"),
    blend: true,
    min: 0,
    max: 300,
    length: 7,
    size: displaySize(7),
    // Cruises at about 2.5 m/s (9 km/h); bursts reach far more.
    speed: 2.5,
    faceRight: false,
    fact: "This is an orca. It is the largest dolphin species.",
  },
  leatherback: {
    src: "animals/leatherback.webp",
    ...sheet("leatherback"),
    blend: true,
    min: 0,
    max: 1300,
    length: 2,
    size: displaySize(2),
    // Cruises at about 0.7 m/s on long migrations.
    speed: 0.7,
    faceRight: true,
    fact: "This is a leatherback sea turtle. It breathes air, yet it can dive more than 1 km deep.",
  },
  sperm: {
    src: "animals/sperm.webp",
    ...sheet("sperm"),
    blend: true,
    min: 0,
    max: 2250,
    length: 16,
    size: displaySize(16),
    // Cruises at about 1.3 m/s (5 km/h).
    speed: 1.3,
    faceRight: false,
    fact: "This is a sperm whale. It is the largest toothed predator.",
  },
  gulper: {
    src: "animals/gulper.webp",
    ...sheet("gulper"),
    blend: true,
    min: 500,
    max: 3000,
    length: 0.75,
    size: displaySize(0.75),
    // A slow swimmer that mostly drifts, waiting for prey.
    speed: 0.15,
    faceRight: true,
    fact: "This is a gulper eel. Its whip-like tail glows pink.",
  },
  tripod: {
    src: "animals/tripod.webp",
    ...sheet("tripod"),
    blend: true,
    min: 400,
    max: 5000,
    length: 0.35,
    size: displaySize(0.35),
    // Mostly stands still on its fin rays; swims only in short, slow moves.
    speed: 0.05,
    faceRight: false,
    fact: "This is a tripod fish. It stands on its long fin rays on the ocean floor, facing the current, and waits for food to drift by.",
  },
  dumbo: {
    src: "animals/dumbo.webp",
    ...sheet("dumbo"),
    blend: true,
    min: 1000,
    max: 7000,
    length: 0.3,
    size: displaySize(0.3),
    // Flaps its ear-like fins slowly, a few centimetres a second.
    speed: 0.07,
    faceRight: false,
    fact: "This is a dumbo octopus. It is very cute.",
  },
  comb: {
    src: "animals/comb.webp",
    ...sheet("comb"),
    blend: true,
    min: 1500,
    max: 7000,
    length: 0.15,
    size: displaySize(0.15),
    // Rows itself along on beating cilia, about 2 cm/s.
    speed: 0.02,
    // Each comb jelly beats its cilia at its own pace, from 0.6 to 1.5 times the
    // sheet's (0.1 to 0.25 of Meshy's pace, as chosen in the viewer).
    pace: [0.1 / 0.17, 0.25 / 0.17],
    // Comb jellies of every size are about, from young to full-grown (69 to 118 px).
    sizes: [0.73, 1.25],
    faceRight: true,
    fact: "This is a comb jelly. Comb jellies are predators that range in size from 1.5 mm to 1.5 m. They are not related to jellyfish.",
  },
  snailfish: {
    src: "animals/snailfish.webp",
    ...sheet("snailfish"),
    blend: true,
    min: 6198,
    max: 8178,
    length: 0.29,
    size: displaySize(0.29),
    // Swims slowly with gentle body waves.
    speed: 0.1,
    faceRight: true,
    fact: "This is a Mariana snailfish. A chemical in its cells helps it withstand the extreme pressure of the deep sea.",
  },
  amphipod: {
    src: "animals/amphipod.webp",
    ...sheet("amphipod"),
    blend: true,
    min: 4700,
    max: 10817,
    length: 0.04,
    size: displaySize(0.04),
    // Swims a few body lengths a second, about 5 cm/s.
    speed: 0.05,
    // Its see-through shell and legs show the teal glow through them as a green
    // shimmer, so its calm glow is kept faint.
    glow: 0.25,
    faceRight: false,
    fact: "This is a hadal amphipod. Because of deep-sea gigantism, hadal amphipods grow larger than those in shallow water.",
  },
};

export type AnimalId = keyof typeof ANIMAL_DEFS;
export const ANIMAL_IDS = Object.keys(ANIMAL_DEFS) as AnimalId[];
