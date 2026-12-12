import { W } from "./constants.ts";
import type { Entity, MetaProgress, Mode, Particle, Pop, Run } from "./types.ts";

interface GameState {
  mode: Mode;
  run: Run | null;
  entities: Entity[];
  particles: Particle[];
  pops: Pop[];
  time: number;
  lastXp: number;
  flash: number;
  shake: number;
  introT: number;
  splashed: boolean;
  diveHover: number;
  confirmReset: boolean;
}

export const game: GameState = {
  mode: "title",
  run: null,
  entities: [],
  particles: [],
  pops: [],
  time: 0,
  lastXp: 0,
  flash: 0,
  shake: 0,
  introT: 0,
  splashed: false,
  diveHover: 0,
  confirmReset: false,
};

export function getRun(): Run {
  if (!game.run) {
    throw new Error("This game mode requires an active dive");
  }
  return game.run;
}

export function createRun(levels: MetaProgress["lv"]): Run {
  return {
    depth: 0,
    x: W / 2,
    vx: 0,
    hitMul: 1,
    air: 85 + (levels.air ?? 0) * 45,
    maxAir: 85 + (levels.air ?? 0) * 45,
    drain: 2.1,
    sink: 50 * (1 + (levels.weight ?? 0) * 0.2),
    move: 1 + (levels.fins ?? 0) * 0.15,
    dashCd: 1.6 * (1 - (levels.dash ?? 0) * 0.12),
    dashT: 0,
    dashing: 0,
    facing: 1,
    light: 120 + (levels.lamp ?? 0) * 120,
    dist: 0,
    distMul: 1 - (levels.calm ?? 0) * 0.12,
    inv: 0,
    spawnT: 1,
    airT: 4,
    pearlT: 12,
    pet: null,
    darkDone: false,
    dark: null,
    narration: null,
    msIndex: 0,
    titanic: false,
    beast: null,
    boss: null,
    choices: [],
    choiceFx: null,
    quiz: null,
    challenge: null,
    bonusXp: 0,
    timeXp: 0,
    wallOff: 0,
    age: 0,
    atBottom: false,
    anchorT: 0,
    lifeT: 0,
    maze: null,
    mazeDone: false,
    said5000: false,
    said8000: false,
    saidFirstDist: false,
    said50: false,
    seenAnimals: {},
    animalCount: {},
    factQueue: [],
    fact: null,
    cause: "",
  };
}
