import { ANIMAL_DEFS, ANIMAL_IDS, type AnimalId } from "./animals.ts";
import type { PickupType, Run } from "./types.ts";
import { DARK_GAME_DEPTH, H, MAZE_DEPTH, PX, W, WALL } from "./constants.ts";
import { MILESTONES } from "./content.ts";
import { game, getRun } from "./state.ts";
import { lerp } from "./math.ts";

export function spawnEntity(forceFriendly = false) {
  const run = getRun();
  const d = run.depth;
  const threat = run.dist / 100;
  let roll = Math.random();
  const x = WALL + 60 + Math.random() * (W - 2 * WALL - 120);
  let type: "rock" | "jelly" | "eel" = "rock";
  let species: AnimalId | undefined;

  // Peaceful wildlife is common in calm water, but grows scarce as the trench is disturbed.
  const friendlyChance = d > 60 ? 0.3 * (1 - threat * 0.6) : 0;
  if (forceFriendly || roll < friendlyChance) {
    // Plan ahead: pick species for the depth the diver will be at when this spawn
    // scrolls up to them, so the right animals arrive at the right depth.
    const travel = (H + 120 - 380) / (run.sink * PX);
    const pd = d + run.sink * depthRateMul(d) * travel;
    // Only the Meshy animals (the ones with fun facts) appear.
    const pool = ANIMAL_IDS.filter((id) => pd >= ANIMAL_DEFS[id].min && pd <= ANIMAL_DEFS[id].max);
    species = pool.length ? pool[Math.floor(Math.random() * pool.length)] : "amphipod";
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
    const size = ANIMAL_DEFS[species].size * (0.92 + Math.random() * 0.16);
    const half = size / 2 + 10;
    game.entities.push({
      type: "friendly",
      species,
      x: Math.max(WALL + half, Math.min(W - WALL - half, x)),
      y: H + 60 + size * 0.4,
      size,
      rad: size * (species === "comb" ? 0.4 : 0.2),
      t,
      dir,
      cautious: false,
      panicked: false,
      panicFlash: 0,
      swim: 35 + Math.random() * 35,
      phase: Math.random() * Math.PI * 2,
    });
  } else if (type === "rock") {
    const size = 120 + Math.random() * 90;
    game.entities.push({ type, x, y, t, size, rad: size * 0.38, rot: Math.random() * 6 });
  } else if (type === "jelly") {
    game.entities.push({
      type,
      x,
      y,
      t,
      size: 100,
      rad: 36,
      hue: Math.random() < 0.5 ? "120,255,255" : "255,120,240",
    });
  } else {
    game.entities.push({
      type,
      x: dir > 0 ? WALL - 100 : W - WALL + 100,
      y: H + 60 + Math.random() * 200,
      t,
      size: 230,
      rad: 40,
      dir,
    });
  }
}

// Depth-counter speed multiplier. The screen always scrolls at the same pixel speed;
// only the metres-per-second readout changes. Early zones are dense, so metres tick
// slowly there; the huge deep zones tick faster.
export function depthRateMul(d: number) {
  if (d < 3000) {
    return 0.25;
  }
  if (d < 6000) {
    return lerp(0.25, 2.5, (d - 3000) / 3000);
  }
  return 2.5;
}

// RULE: zone banners must NEVER delete on-screen objects. Instead, stop spawning early
// enough that everything already spawned has scrolled off before the banner appears.
export function inSafeLookahead(r: Run) {
  const crossSeconds = (H + 120 + 300) / (r.sink * PX); // time for a spawn to leave the top
  const metresPerSecond = r.sink * depthRateMul(r.depth);
  if (
    !r.darkDone &&
    (r.dark || (DARK_GAME_DEPTH - r.depth) / metresPerSecond < crossSeconds + 0.3)
  ) {
    return true;
  }
  if (
    r.darkDone &&
    !r.mazeDone &&
    (r.maze || (MAZE_DEPTH - r.depth) / metresPerSecond < crossSeconds + 0.3)
  ) {
    return true;
  }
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
