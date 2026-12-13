import type { AnimalId } from "./animals.ts";
import type { Beast } from "./beast.ts";

export interface Point {
  x: number;
  y: number;
}

export type Mode = "title" | "intro" | "play" | "choice" | "challenge" | "quiz" | "dead" | "win";

export interface MetaProgress {
  xp: number;
  best: number;
  lv: Partial<Record<"air" | "fins" | "dash" | "lamp" | "calm" | "weight", number>>;
  anglerUnlocked?: boolean;
  dives?: number;
}

interface EntityBase extends Point {
  t: number;
  size: number;
  rad: number;
  dead?: boolean;
  lightFade?: number;
}

export interface MazeJelly extends EntityBase {
  type: "mazeJelly";
  sway: number;
}

export type PickupType = "air" | "pearl" | "pet" | "anchor";

export type Entity = EntityBase &
  (
    | { type: "rock"; rot: number; darkRock?: false }
    | { type: "rock"; rot: number; darkRock: true; vy: number }
    | { type: "jelly"; hue: "120,255,255" | "255,120,240" }
    | { type: "eel"; dir: number }
    | { type: "boltLight"; vx: number; vy: number }
    | { type: PickupType; spotted?: boolean }
    | MazeJelly
    | {
        type: "friendly";
        species: AnimalId;
        // Animation clock in frames. Speeding it up while panicked keeps the pose continuous.
        anim: number;
        dir: number;
        phase: number;
        swim: number;
        // How fast this one plays its swim cycle, relative to the sheet.
        pace: number;
        cautious: boolean;
        // Eases toward 1 while cautious and back to 0, so the wary look fades in and out.
        alert: number;
        panicked: boolean;
        panicFlash: number;
        spotted?: boolean;
      }
  );

export interface Particle extends Point {
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  r: number;
}

export interface Pop extends Point {
  text: string;
  color: string;
  t: number;
}

export interface Companion extends Point {
  angle: number;
  lampX?: number;
  lampY?: number;
}

export interface Milestone {
  d: number;
  label?: string;
  title: string;
  facts: string[];
  final?: boolean;
}

export interface Power {
  id: string;
  name: string;
  desc: string;
  offerGroup?: "air" | "disturbance";
  apply: (run: Run) => void;
}

export type Arrow = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";
export interface Riddle {
  q: string;
  a: string[];
  c: number;
}
export interface ChallengeDef {
  type: "boss" | "riddle" | "qte";
  title: string;
}
export type Challenge = { def: ChallengeDef; t: number } & (
  | { riddle: Riddle }
  | { seq: Arrow[]; pos: number }
);

export interface DarkGame {
  row: number;
  t: number;
  lastSafe: number;
  text: string;
  textT: number;
  // When the current text appeared, so it can surface letter by letter.
  textAt: number;
  endT: number;
  intro: boolean;
  introMax: number;
}

export interface Maze {
  row: number;
  acc: number;
  cx: number;
  drift: number;
  textT: number;
  t: number;
}

export type Sighting = AnimalId | "anglerfish" | "eel";

export type QuizStyle = "swim" | "pool";

export interface QuizQuestion {
  q: string;
  opts: string[];
  c: number;
  fact: string;
}

export interface Quiz {
  style: QuizStyle;
  stage: "speech" | "question" | "answer";
  page: number;
  qi: number;
  questions: QuizQuestion[];
  t: number;
  picked: number;
  pt: number;
  // Swim style: the diver steers into an answer and holds there to choose it.
  diver: { x: number; y: number; vx: number; vy: number; facing: number };
  dwell: number[];
}

// Practice runs from the title cheat menu: one event, then back to the title.
export type PracticeId = "dark" | "maze" | "quiz" | (string & {});

// How a dive ended, which picks the closing sequence.
export type EndingKind = "air" | "beast" | "octopus" | "ended" | "win";

export interface Run {
  depth: number;
  x: number;
  vx: number;
  hitMul: number;
  air: number;
  maxAir: number;
  drain: number;
  sink: number;
  move: number;
  dashCd: number;
  dashT: number;
  dashing: number;
  facing: number;
  light: number;
  dist: number;
  distMul: number;
  inv: number;
  // Seconds left of the blinking after a hit. A dash's brief grace doesn't blink.
  hurt: number;
  spawnT: number;
  airT: number;
  pearlT: number;
  pet: Companion | null;
  darkDone: boolean;
  dark: DarkGame | null;
  narration: { m: Milestone; t: number } | null;
  msIndex: number;
  titanic: boolean;
  beast: Beast | null;
  boss: { title: string; t: number; max: number; x: number; shotT: number } | null;
  choices: Power[];
  choiceFx: { t: number; picked: number; pt: number; hover: number[] } | null;
  challenge: Challenge | null;
  quiz: Quiz | null;
  bonusXp: number;
  timeXp: number;
  wallOff: number;
  age: number;
  atBottom: boolean;
  anchorT: number;
  lifeT: number;
  maze: Maze | null;
  mazeDone: boolean;
  said5000: boolean;
  said8000: boolean;
  saidFirstDist: boolean;
  said50: boolean;
  seenAnimals: Partial<Record<Sighting, true>>;
  // How often each species has appeared this dive.
  animalCount: Partial<Record<AnimalId, number>>;
  factQueue: Sighting[];
  // The sighting on screen, from t0 until `until`; the next waits in factQueue.
  fact: { id: Sighting; t0: number; until: number } | null;
  cause: string;
  // The record before this dive, for the dive log.
  prevBest: number;
  practice: PracticeId | null;
  // Seconds left before a cleared practice event returns to the title.
  practiceEndT: number;
  // Extra special events (src/events): the running one, their state and the cleared ones.
  activeEvent: string | null;
  eventState: Record<string, unknown>;
  eventsDone: Record<string, true>;
}
