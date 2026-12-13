import { H, W } from "./constants.ts";
import { entityLightFade, wallInset } from "./rules.ts";
import type { Entity, Run, Sighting } from "./types.ts";

function species(e: Entity): Sighting | undefined {
  switch (e.type) {
    case "friendly":
      return e.species;
    case "eel":
      return "eel";
    case "pet":
      return "anglerfish";
    case "jelly":
    case "mazeJelly":
      return "comb";
  }
}

function sight(run: Run, id: Sighting, canIntroduce: boolean) {
  run.seenAnimals[id] ??= "seen";
  if (!canIntroduce || run.fact || run.seenAnimals[id] === "introduced") return;
  run.seenAnimals[id] = "introduced";
  run.fact = { id, t0: run.age, until: run.age + 7 };
}

export function updateSightings(run: Run, entities: Entity[], ready: (id: Sighting) => boolean) {
  const canIntroduce = !run.atBottom && (!run.beast || run.beast.eat < 0);
  if (run.fact && run.age >= run.fact.until) run.fact = null;
  if (run.pet && !run.practice && ready("anglerfish")) sight(run, "anglerfish", canIntroduce);
  const inset = Math.max(0, wallInset(run.depth));
  for (const e of entities) {
    const id = species(e);
    if (!id || run.seenAnimals[id] === "introduced" || e.dead) continue;
    if (e.y <= 0 || e.y >= H - 80 || e.x <= inset || e.x >= W - inset) continue;
    if (entityLightFade(e, run) <= 0.3 || !ready(id)) continue;
    sight(run, id, canIntroduce);
  }
}
