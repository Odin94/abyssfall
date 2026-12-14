import { ANIMAL_DEFS, ANIMAL_IDS, swimSpeed, type AnimalId } from "./animals.ts";
import type { PickupType, Run } from "./types.ts";
import { H, PX, W, WALL } from "./constants.ts";
import { MILESTONES } from "./content.ts";
import { game, getRun } from "./state.ts";
import { clamp01, lerp } from "./math.ts";

// Every species should be met at least this often on a full dive.
export const ANIMAL_QUOTA = 2;

// The depth the diver will have reached when a spawn now has scrolled up to them,
// so the right animals arrive at the right depth.
export function arrivalDepth(run: Run) {
  const travel = (H + 120 - 380) / (run.sink * PX);
  return run.depth + run.sink * depthRateMul(run.depth) * travel;
}

// Species not yet met ANIMAL_QUOTA times whose depth range is about to run out
// before the diver can meet them that often.
export function animalRunningOut(run: Run) {
  const pd = arrivalDepth(run);
  const metresPerSecond = run.sink * depthRateMul(pd);
  return ANIMAL_IDS.find((id) => {
    const { min, max } = ANIMAL_DEFS[id];
    const owed = ANIMAL_QUOTA - (run.animalCount[id] ?? 0);
    // Allow about 3 s per appearance still owed.
    return owed > 0 && pd >= min && pd <= max && (max - pd) / metresPerSecond < owed * 3;
  });
}

export function spawnEntity(forceFriendly = false, forceSpecies?: AnimalId) {
  const run = getRun();
  const d = run.depth;
  const threat = run.dist / 100;
  let roll = Math.random();
  const x = WALL + 60 + Math.random() * (W - 2 * WALL - 120);
  let type: "rock" | "jelly" | "eel" = "rock";
  let species: AnimalId | undefined;

  // Peaceful wildlife is common in calm water, but grows scarce as the trench is disturbed.
  const friendlyChance = d > 60 ? 0.3 * (1 - threat * 0.6) : 0;
  if (forceSpecies || forceFriendly || roll < friendlyChance) {
    // Plan ahead: pick species for the depth the diver will be at on arrival.
    const pd = arrivalDepth(run);
    // Only the Meshy animals (the ones with fun facts) appear.
    const pool = ANIMAL_IDS.filter((id) => pd >= ANIMAL_DEFS[id].min && pd <= ANIMAL_DEFS[id].max);
    // Species not yet met often enough come first.
    const owed = pool.filter((id) => (run.animalCount[id] ?? 0) < ANIMAL_QUOTA);
    const choices = owed.length ? owed : pool;
    species =
      forceSpecies ??
      (choices.length ? choices[Math.floor(Math.random() * choices.length)] : "amphipod");
    run.animalCount[species] = (run.animalCount[species] ?? 0) + 1;
  } else {
    roll = (roll - friendlyChance) / (1 - friendlyChance);
    let jellyChance = 0;
    let eelChance = 0;
    if (d > 2500) {
      jellyChance = 0.25 + threat * 0.1;
      eelChance = 0.22 + threat * 0.2;
    } else if (d > 1200) {
      jellyChance = 0.3 + threat * 0.12;
      eelChance = 0.15 + threat * 0.15;
    } else if (d > 150) {
      jellyChance = 0.33 + threat * 0.15;
    }
    if (roll < jellyChance) {
      type = "jelly";
    } else if (roll < jellyChance + eelChance) {
      type = "eel";
    }
  }

  if (!species && type === "rock" && Math.random() < 0.5) {
    return; // half as many rocks
  }
  const t = Math.random() * 6;
  const dir = Math.random() < 0.5 ? -1 : 1;
  const y = H + 120;
  if (species) {
    const def = ANIMAL_DEFS[species];
    const [small, large] = "sizes" in def ? def.sizes : [0.92, 1.08];
    const size = def.size * (small + Math.random() * (large - small));
    const [slow, fast] = "pace" in def ? def.pace : [1, 1];
    const half = size / 2 + 10;
    game.entities.push({
      type: "friendly",
      species,
      x: Math.max(WALL + half, Math.min(W - WALL - half, x)),
      y: H + 60 + size * 0.4,
      size,
      rad: size * (species === "comb" ? 0.4 : 0.2),
      t,
      anim: t * def.fps,
      dir,
      cautious: false,
      alert: 0,
      panicked: false,
      panicFlash: 0,
      // The species' own pace, give or take 15%.
      swim: swimSpeed(def.speed) * (0.85 + Math.random() * 0.3),
      pace: slow + Math.random() * (fast - slow),
      phase: Math.random() * Math.PI * 2,
    });
  } else if (type === "rock") {
    const size = 120 + Math.random() * 90;
    game.entities.push({ type, x, y, t, size, rad: size * 0.38, rot: Math.random() * 6 });
  } else if (type === "jelly") {
    // Stinging comb jellies of every size, drawn 64 to 115 px wide.
    const size = 56 + Math.random() * 44;
    game.entities.push({
      type,
      x,
      y,
      t,
      size,
      rad: size * 0.36,
      hue: Math.random() < 0.5 ? "120,255,255" : "255,120,240",
    });
  } else {
    game.entities.push({
      type,
      x: dir > 0 ? WALL - 180 : W - WALL + 180,
      y: H + 60 + Math.random() * 200,
      t,
      size: 345,
      rad: 60,
      dir,
    });
  }
}

const RAMP_START = 3000;
const RAMP_END = 6000;
const SHALLOW_RATE = 0.25;
const DEEP_RATE = 2.5;
const RATE_SLOPE = (DEEP_RATE - SHALLOW_RATE) / (RAMP_END - RAMP_START);

// Depth-counter speed multiplier. The screen always scrolls at the same pixel speed;
// only the metres-per-second readout changes. Early zones are dense, so metres tick
// slowly there; the huge deep zones tick faster.
export function depthRateMul(d: number) {
  return lerp(SHALLOW_RATE, DEEP_RATE, clamp01((d - RAMP_START) / (RAMP_END - RAMP_START)));
}

function scrollAtDepth(depth: number) {
  const shallow = Math.min(depth, RAMP_START) / SHALLOW_RATE;
  const ramp = Math.log(depthRateMul(depth) / SHALLOW_RATE) / RATE_SLOPE;
  const deep = Math.max(0, depth - RAMP_END) / DEEP_RATE;
  return PX * (shallow + ramp + deep);
}

export function remainingSpawnDistance(depth: number, eventDepth: number | undefined) {
  if (eventDepth === undefined) return Infinity;
  const spawnToExit = H + 300;
  return scrollAtDepth(eventDepth) - scrollAtDepth(depth) - spawnToExit - H / 2;
}

export function spawnInterval(run: Run, remaining: number) {
  const threat = run.dist / 100;
  const rate = (1.6 + run.depth / 2500) * (1 + 1.2 * threat ** 1.3);
  const interval = 0.6 / rate;
  if (remaining > H) return interval;
  const maxSpacing = H / 15;
  return Math.min(interval, maxSpacing / (run.sink * PX));
}

// RULE: zone banners must NEVER delete on-screen objects. Instead, stop spawning early
// enough that everything already spawned has scrolled off before the banner appears.
export function inSafeLookahead(r: Run) {
  const crossSeconds = (H + 120 + 300) / (r.sink * PX); // time for a spawn to leave the top
  const metresPerSecond = r.sink * depthRateMul(r.depth);
  if (r.msIndex >= MILESTONES.length) {
    return false;
  }
  const secondsToZone = (MILESTONES[r.msIndex].d - r.depth) / metresPerSecond;
  return secondsToZone < crossSeconds + 0.3;
}

export function spawnPickup(type: PickupType) {
  const run = getRun();
  const sizes = { pearl: 80, pet: 124, air: 50, anchor: 110 };
  const radii = { pearl: 40, pet: 48, air: 30, anchor: 46 };
  let x = WALL + 80 + Math.random() * (W - 2 * WALL - 160);
  if (type === "pet" || type === "anchor") {
    const side = Math.random() < 0.5 ? -1 : 1;
    x = Math.max(WALL + 90, Math.min(W - WALL - 90, run.x + side * (180 + Math.random() * 130)));
  }
  game.entities.push({ type, x, y: H + 80, t: 0, rad: radii[type], size: sizes[type] });
}
