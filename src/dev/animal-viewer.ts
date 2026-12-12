// Development viewer: one animal over the water, played from the original Meshy
// sheet in meshy/ (16 poses), next to that sheet. Open /viewer.html?animal=sperm on
// the dev server. Click a cell of the sheet to switch that pose off or on. R starts
// a new play order: click the cells in the order they should play, then R again to
// finish. Poses are cross-faded, over the beat length the game uses for the animal.
// Choices are kept per animal across reloads; the game itself is not changed.
//   Space: pause or play   Left / Right: step while paused   S: speed (kept per animal)   Z: zoom
//   B: cross-fade   E: even pace   N: next animal   D: back to the sheet's order
//   W: smoothed in-betweens (default: bent along the body, or morphed outlines for
//      round animals) or plain cross-fades. The buttons above the sheet pick the animal.
//   X: save this animal's swim cycle into the game (Shift+X: every animal), with its
//      chosen poses and speed: assets/animals/<id>.webp and src/game/animal-sheets.ts.
import { animalFrames, eelFrames } from "../assets/sprites.ts";
import {
  evenPace,
  keySpriteBackground,
  ANGLER_CELLS,
  paceStarts,
  sliceAnglerSheet,
} from "../assets/sprite-sheets.ts";
import { cutPoses, type Anchor } from "../assets/meshy-cut.ts";
import { bentInbetweens, morphInbetweens, type BendOptions } from "../assets/inbetween.ts";
import { H, W } from "../game/constants.ts";
import { ANIMAL_DEFS, ANIMAL_IDS, type AnimalId } from "../game/animals.ts";
import { canvas, ctx, get2d, viewport } from "../platform/canvas.ts";
import { drawAnimal } from "../render/sprites.ts";
import { waterColor } from "../render/world.ts";

// Besides the friendly animals, the viewer shows the game's hostile eel, and for a
// look only (X does not save them) the giant octopus and the anglerfish companion.
type Extra = "eel" | "octopus" | "angler";
type ViewerId = AnimalId | Extra;
const VIEWER_IDS: ViewerId[] = [...ANIMAL_IDS, "eel", "octopus", "angler"];
const SAVED: ViewerId[] = [...ANIMAL_IDS, "eel"];
// How the game draws them: width in px, depth range in m and facing.
const EXTRAS: Record<Extra, { size: number; min: number; max: number; faceRight: boolean }> = {
  eel: { size: 345, min: 1200, max: 4000, faceRight: true },
  octopus: { size: 640, min: 10000, max: 11000, faceRight: true },
  angler: { size: 88, min: 1000, max: 2000, faceRight: true },
};
// What the viewer needs of a creature: its drawn size, depth range and facing.
const info = (animal: ViewerId) =>
  animal === "eel" || animal === "octopus" || animal === "angler"
    ? EXTRAS[animal]
    : ANIMAL_DEFS[animal];

const SPEEDS = [1, 0.5, 0.25, 0.17, 0.1];
const ZOOMS = [1, 1.5, 2];
// The sheet fills the right of the screen; the animal swims on the left.
const PANEL = { x: 960, y: 210, w: 920, h: 850 };
const ANIMAL_AT = { x: 470, y: 600 };

// The original Meshy sheets: 4 x 4 poses each.
const MESHY: Record<ViewerId, string> = {
  orca: "Meshy_AI_orca_scientific_swim_cycle_sprite_sheet.png",
  leatherback: "Meshy_AI_leatherback_turtle_scientific_swim_cycle.png",
  sperm: "Meshy_AI_sperm_whale_scientific_swim_cycle.png",
  gulper: "Meshy_AI_gulper_eel_scientific_swim_cycle.png",
  tripod: "Meshy_AI_tripod_fish_scientific_swim_cycle.png",
  dumbo: "Meshy_AI_dumbo_octopus_scientific_swim_cycle.png",
  comb: "Meshy_AI_comb_jelly_scientific_swim_cycle.png",
  snailfish: "Meshy_AI_mariana_snailfish_scientific_swim_cycle.png",
  amphipod: "Meshy_AI_hadal_amphipod_scientific_swim_cycle.png",
  eel: "Meshy_AI_UndulatingTailSwimSpriteSheet.png",
  octopus: "Meshy_AI_Octopus Flawless Tentacle Consistency.png",
  angler: "../assets/new_assets/Meshy_AI_detailed_spaced_anglerfish_turnaround.png",
};
// Columns and rows of poses on each sheet (default 4 x 4).
const GRIDS: Partial<Record<ViewerId, [number, number]>> = { octopus: [6, 4], angler: [7, 4] };
const GRID = 4;
// Sheets with numbers in the cells' corners and lines between the cells.
const LABELLED = new Set<ViewerId>(["eel", "octopus"]);
// Animals that swim by bending the body (whales, fish, eels). The others paddle or
// pulse (the turtle's flippers, the octopus's fins, the jelly), so their poses are
// morphed into each other without bending.
const BENDS = new Set<ViewerId>(["orca", "sperm", "gulper", "tripod", "snailfish", "eel"]);
// The part of each animal that stays in place from pose to pose (default: the head).
const ANCHOR: Partial<Record<ViewerId, Anchor>> = {
  leatherback: "body",
  dumbo: "eye",
  octopus: "body",
};
// The orca stays as first approved: cut on the grid, bent within a band around the
// body, with no separate handling of thin parts.
const GRID_CUT = new Set<ViewerId>(["orca"]);
const BEND_OPTIONS: Partial<Record<ViewerId, BendOptions>> = {
  orca: { reachAll: false, thin: "none" },
};
// Animals on black whose body is not see-through: only the black around them goes.
const SOLID = new Set<ViewerId>(["eel"]);
// Kept on its black background (nothing keyed out or cut away), steadied on its head
// and shown on black; its poses are cross-faded.
// Turned rather than swimming: its poses are cross-faded, which keeps every part
// (morphing outlines between turnaround poses loses fins and the lure on the way).
const CROSS_FADE = new Set<ViewerId>(["angler"]);
const ON_BLACK = new Set<ViewerId>(["octopus"]);
// Thin parts that switch over halfway instead of fading (a moving antenna would
// otherwise show twice, faintly, and flicker).
const SWITCH_THIN = new Set<ViewerId>(["amphipod"]);
// Play speed chosen for each animal so far (S changes it, and it is remembered).
const SPEED: Partial<Record<ViewerId, number>> = {
  orca: 0.5,
  leatherback: 1,
  sperm: 1,
  gulper: 0.25,
  tripod: 0.17,
  dumbo: 0.25,
  comb: 0.17,
  snailfish: 0.5,
  amphipod: 0.25,
  eel: 0.5,
};
// Played frames per pose: enough steps for the even pacing to spread jumps finely.
const STEPS_PER_POSE = 6;

const asked = new URLSearchParams(location.search).get("animal") as ViewerId | null;
let id: ViewerId = asked && VIEWER_IDS.includes(asked) ? asked : "sperm";

const state = {
  anim: 0,
  paused: false,
  speed: 0,
  zoom: 0,
  blend: true,
  even: true,
  bend: true,
  wiggle: false,
};
// The poses as played: the chosen order, or with G its overlapping triplets.
let playedOrder: number[] = [];
// How the shown in-betweens are made.
let made:
  | "bent along the body"
  | "outline morphed"
  | "cross-faded"
  | "motion-traced"
  | "cross-faded (order changed: rerun tools/motion_inbetweens.py)" = "cross-faded";

interface Sheet {
  image: HTMLImageElement;
  raw: HTMLCanvasElement[];
  cols: number;
  rows: number;
  // In-betweens made ahead by tools/motion_inbetweens.py, for the order they were made for.
  traced?: { order: number[]; starts: number[]; frames: HTMLCanvasElement[] };
  // Cells of uneven size, in sheet pixels, where the poses are not on an even grid.
  cells?: { x: number; y: number; w: number; h: number }[];
}
const sheets = new Map<ViewerId, Sheet>();
let order: number[] = [];
// While picking a new order: the cells clicked so far, and the order to go back to.
let picking: number[] | null = null;
let before: number[] = [];
let played: HTMLCanvasElement[] = [];
let starts: number[] = [];

const def = () => info(id);
const storeKey = () => `animal-viewer-meshy-${id}`;
const speedKey = () => `animal-viewer-speed-${id}`;
const sheetOrder = (count: number) => Array.from({ length: count }, (_, i) => i);
// The game's beat length for this animal.
// How long one cycle of Meshy's 16 poses lasts at speed 1, in s (the game's beat
// before any animal was saved from here).
const BASE_BEAT: Record<ViewerId, number> = {
  orca: 92 / 42,
  leatherback: 41 / 28,
  sperm: 108 / 41,
  gulper: 19 / 14,
  tripod: 17 / 11,
  dumbo: 28 / 16,
  comb: 16 / 11,
  snailfish: 18 / 13.5,
  amphipod: 16 / 12,
  eel: 16 / 12,
  octopus: 24 / 12,
  angler: 28 / 12,
};
const beat = () => BASE_BEAT[id];
const speedOf = (animal: ViewerId) =>
  Number(localStorage.getItem(`animal-viewer-speed-${animal}`) ?? SPEED[animal] ?? 1);

// Left and right edge of the opaque body in a frame.
function bodySpan(frame: HTMLCanvasElement) {
  const { width: w, height: h } = frame;
  const d = get2d(frame, { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let left = w;
  let right = 0;
  for (let p = 0; p < w * h; p++) {
    if (d[p * 4 + 3] > 128) {
      left = Math.min(left, p % w);
      right = Math.max(right, p % w);
    }
  }
  return [left, right];
}

// The first cutter, kept for the orca: the sheet cut into its 16 grid cells,
// background removed, each moved so the head (the opacity-weighted middle of the
// front quarter of the body) lands on the same spot.
function gridPoses(image: HTMLImageElement, headRight: boolean) {
  const sheet = document.createElement("canvas");
  sheet.width = image.naturalWidth;
  sheet.height = image.naturalHeight;
  const g = get2d(sheet, { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const pixels = g.getImageData(0, 0, sheet.width, sheet.height);
  keySpriteBackground(pixels, 19);
  g.putImageData(pixels, 0, 0);
  const w = sheet.width / GRID;
  const h = sheet.height / GRID;
  const cells = Array.from({ length: GRID * GRID }, (_, i) => {
    const cell = document.createElement("canvas");
    cell.width = w;
    cell.height = h;
    get2d(cell).drawImage(sheet, (i % GRID) * w, Math.floor(i / GRID) * h, w, h, 0, 0, w, h);
    return cell;
  });
  const heads = cells.map((cell) => {
    const [left, right] = bodySpan(cell);
    const quarter = (right - left) / 4;
    const [x0, x1] = headRight ? [right - quarter, right] : [left, left + quarter];
    const d = get2d(cell).getImageData(0, 0, w, h).data;
    let sum = 0;
    let sumX = 0;
    let sumY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = Math.floor(x0); x <= x1; x++) {
        const a = d[(y * w + x) * 4 + 3];
        sum += a;
        sumX += a * x;
        sumY += a * y;
      }
    }
    return sum ? [sumX / sum, sumY / sum] : [w / 2, h / 2];
  });
  const mean = [0, 1].map((k) => heads.reduce((s, c) => s + c[k], 0) / heads.length);
  return cells.map((cell, i) => {
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    get2d(out).drawImage(cell, mean[0] - heads[i][0], mean[1] - heads[i][1]);
    return out;
  });
}

function load(animal: ViewerId) {
  id = animal;
  history.replaceState(null, "", `?animal=${animal}`);
  picking = null;
  state.anim = 0;
  state.speed = Math.max(0, SPEEDS.indexOf(speedOf(animal)));
  played = [];
  starts = [];
  void ensureSheet(animal).then((sheet) => {
    if (id === animal) restoreOrder(sheet);
  });
}

// The animal's Meshy sheet, cut into its poses (loaded once).
async function ensureSheet(animal: ViewerId) {
  const known = sheets.get(animal);
  if (known) return known;
  let image = new Image();
  image.src = `/meshy/${MESHY[animal]}`;
  await image.decode();
  const [cols, rows] = GRIDS[animal] ?? [GRID, GRID];
  if (LABELLED.has(animal)) image = await withoutLabels(image, cols, rows);
  const anchor = ANCHOR[animal] ?? "head";
  const headRight = info(animal).faceRight;
  // The anglerfish sheet is cut the way the game cuts it.
  const raw =
    animal === "angler"
      ? steadyVertically(sliceAnglerSheet(image).map((frame) => frame.image))
      : ON_BLACK.has(animal)
        ? eyePoses(image, cols, rows)
        : GRID_CUT.has(animal)
          ? gridPoses(image, headRight)
          : cutPoses(image, [cols, rows], anchor, headRight, SOLID.has(animal));
  const sheet: Sheet = {
    image,
    raw,
    cols,
    rows,
    cells: animal === "angler" ? ANGLER_CELLS : undefined,
    traced: ON_BLACK.has(animal) ? await loadTraced(animal) : undefined,
  };
  sheets.set(animal, sheet);
  return sheet;
}

// Moves each pose up or down so the middle of its solid body is at the same height,
// so it does not bob.
function steadyVertically(poses: HTMLCanvasElement[]) {
  const middles = poses.map((pose) => {
    const { width: w, height: h } = pose;
    const d = get2d(pose, { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    let [sum, n] = [0, 0];
    for (let p = 0; p < w * h; p++) {
      if (d[p * 4 + 3] > 200) {
        sum += Math.floor(p / w);
        n++;
      }
    }
    return n ? sum / n : h / 2;
  });
  const target = middles.reduce((a, b) => a + b, 0) / middles.length;
  return poses.map((pose, i) => {
    const out = document.createElement("canvas");
    out.width = pose.width;
    out.height = pose.height;
    get2d(out).drawImage(pose, 0, Math.round(target - middles[i]));
    return out;
  });
}

// The motion-traced in-betweens from tools/motion_inbetweens.py, if made.
async function loadTraced(animal: ViewerId) {
  const response = await fetch(`/meshy/smooth/${animal}.json?${Date.now()}`);
  if (!response.ok) return undefined;
  const info = (await response.json()) as {
    order: number[];
    starts: number[];
    cols: number;
    rows: number;
    frames: number;
  };
  const image = new Image();
  image.src = `/meshy/smooth/${animal}.webp?${Date.now()}`;
  await image.decode();
  const fw = image.naturalWidth / info.cols;
  const fh = image.naturalHeight / info.rows;
  const frames = Array.from({ length: info.frames }, (_, i) => {
    const frame = document.createElement("canvas");
    frame.width = fw;
    frame.height = fh;
    get2d(frame).drawImage(
      image,
      (i % info.cols) * fw,
      Math.floor(i / info.cols) * fh,
      fw,
      fh,
      0,
      0,
      fw,
      fh,
    );
    return frame;
  });
  return { order: info.order, starts: [...info.starts, info.frames], frames };
}

// The cells of a sheet as they are, black background and all, each shifted so its
// glowing eyes land on the same spot. The eyes are the middle of the bright orange
// pixels in a box around the head (top middle of the cell), clear of the tentacles.
function eyePoses(image: HTMLImageElement, cols: number, rows: number) {
  const cw = Math.floor(image.naturalWidth / cols);
  const ch = Math.floor(image.naturalHeight / rows);
  const sheet = document.createElement("canvas");
  sheet.width = image.naturalWidth;
  sheet.height = image.naturalHeight;
  const g = get2d(sheet, { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const eyes = Array.from({ length: cols * rows }, (_, c) => {
    const [x0, y0] = [(c % cols) * cw, Math.floor(c / cols) * ch];
    const box = { x: Math.round(cw * 0.4), y: Math.round(ch * 0.18) };
    const bw = Math.round(cw * 0.32);
    const bh = Math.round(ch * 0.32);
    const d = g.getImageData(x0 + box.x, y0 + box.y, bw, bh).data;
    let [sx, sy, n] = [0, 0, 0];
    for (let p = 0; p < bw * bh; p++) {
      const [r, gr, b] = [d[p * 4], d[p * 4 + 1], d[p * 4 + 2]];
      if (r > 170 && r > gr * 1.5 && b < 110 && gr > 40) {
        sx += p % bw;
        sy += Math.floor(p / bw);
        n++;
      }
    }
    return n ? { x: box.x + sx / n, y: box.y + sy / n } : { x: cw / 2, y: ch / 3 };
  });
  // The eyes alone can drift when one glows less, so match the whole head (the
  // region around and above the eyes) of each pose to the first pose's head.
  const lum = (x: number, y: number, w: number, h: number) => {
    const d = g.getImageData(x, y, w, h).data;
    const out = new Float32Array(w * h);
    for (let p = 0; p < w * h; p++) out[p] = d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2];
    return out;
  };
  const head = { w: 96, h: 90, above: 64 };
  const search = 16;
  const tx = Math.round(eyes[0].x - head.w / 2);
  const ty = Math.round(eyes[0].y - head.above);
  const template = lum(tx, ty, head.w, head.h);
  for (let c = 1; c < eyes.length; c++) {
    const [x0, y0] = [(c % cols) * cw, Math.floor(c / cols) * ch];
    const ex = Math.round(eyes[c].x - head.w / 2);
    const ey = Math.round(eyes[c].y - head.above);
    const ax = Math.max(0, x0 + ex - search);
    const ay = Math.max(0, y0 + ey - search);
    const aw = Math.min(image.naturalWidth - ax, head.w + search * 2);
    const ah = Math.min(image.naturalHeight - ay, head.h + search * 2);
    const area = lum(ax, ay, aw, ah);
    let best = { cost: Infinity, x: 0, y: 0 };
    for (let dy = 0; dy + head.h <= ah; dy++) {
      for (let dx = 0; dx + head.w <= aw; dx++) {
        let cost = 0;
        for (let y = 0; y < head.h && cost < best.cost; y += 2) {
          for (let x = 0; x < head.w; x += 2) {
            const diff = area[(dy + y) * aw + dx + x] - template[y * head.w + x];
            cost += diff * diff;
          }
        }
        if (cost < best.cost) best = { cost, x: dx, y: dy };
      }
    }
    // Where pose 0's eye point falls on this pose's matched head.
    eyes[c] = { x: ax + best.x - x0 + (eyes[0].x - tx), y: ay + best.y - y0 + (eyes[0].y - ty) };
  }
  const mx = eyes.reduce((sum, e) => sum + e.x, 0) / eyes.length;
  const my = eyes.reduce((sum, e) => sum + e.y, 0) / eyes.length;
  // Whole cells, nothing trimmed: each sits on a black canvas with room to shift.
  const offsets = eyes.map((e) => ({ x: Math.round(mx - e.x), y: Math.round(my - e.y) }));
  const margin = Math.max(...offsets.map((o) => Math.max(Math.abs(o.x), Math.abs(o.y))));
  return offsets.map((o, c) => {
    const pose = document.createElement("canvas");
    pose.width = cw + margin * 2;
    pose.height = ch + margin * 2;
    const q = get2d(pose);
    q.fillStyle = "#000";
    q.fillRect(0, 0, pose.width, pose.height);
    const [x0, y0] = [(c % cols) * cw, Math.floor(c / cols) * ch];
    q.drawImage(sheet, x0, y0, cw, ch, margin + o.x, margin + o.y, cw, ch);
    return pose;
  });
}

// Some sheets have a number in each cell's top-left corner and grey lines between
// the cells, and may be slightly see-through: black those out and make it opaque.
async function withoutLabels(image: HTMLImageElement, cols: number, rows: number) {
  const sheet = document.createElement("canvas");
  sheet.width = image.naturalWidth;
  sheet.height = image.naturalHeight;
  const g = get2d(sheet);
  g.fillStyle = "#000";
  g.fillRect(0, 0, sheet.width, sheet.height);
  g.drawImage(image, 0, 0);
  const cw = sheet.width / cols;
  const ch = sheet.height / rows;
  for (let c = 0; c < cols * rows; c++) {
    const [x, y] = [(c % cols) * cw, Math.floor(c / cols) * ch];
    g.fillRect(x, y, 40, 36);
  }
  // The lines between cells are not evenly spaced: black out every row and column
  // that is lit at least 80% of the way across, and two pixels either side.
  const { width: w, height: h } = sheet;
  const d = g.getImageData(0, 0, w, h).data;
  const lit = (p: number) => Math.max(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) > 12;
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (let x = 0; x < w; x++) if (lit(y * w + x)) n++;
    if (n > w * 0.8) g.fillRect(0, y - 2, w, 5);
  }
  for (let x = 0; x < w; x++) {
    let n = 0;
    for (let y = 0; y < h; y++) if (lit(y * w + x)) n++;
    if (n > h * 0.8) g.fillRect(x - 2, 0, 5, h);
  }
  const clean = new Image();
  clean.src = sheet.toDataURL();
  await clean.decode();
  return clean;
}

// The order saved for an animal, or the sheet's own.
function savedOrder(animal: ViewerId, sheet: Sheet) {
  const saved = localStorage.getItem(`animal-viewer-meshy-${animal}`);
  const parsed: unknown = saved ? JSON.parse(saved) : null;
  return Array.isArray(parsed) &&
    parsed.length >= 2 &&
    parsed.every((i) => Number.isInteger(i) && i < sheet.raw.length)
    ? (parsed as number[])
    : sheetOrder(sheet.raw.length);
}

function restoreOrder(sheet: Sheet) {
  order = savedOrder(id, sheet);
  rebuild();
}

// Smoothing takes a few seconds, so it runs after the next frame has shown a note.
let smoothing = false;
function rebuild() {
  const sheet = sheets.get(id);
  if (!sheet || order.length < 2) return;
  localStorage.setItem(storeKey(), JSON.stringify(order));
  smoothing = true;
  const animal = id;
  setTimeout(() => {
    if (id === animal) smooth(sheet);
    smoothing = false;
  }, 50);
}

// 1-2-3, 2-3-4, 3-4-5, …: each step goes two poses on and one back, a wiggle.
function wiggled(poses: number[]) {
  const n = poses.length;
  return poses.flatMap((_, k) => [poses[k], poses[(k + 1) % n], poses[(k + 2) % n]]);
}

function smooth(sheet: Sheet) {
  playedOrder = state.wiggle ? wiggled(order) : order;
  const run = buildRun(id, sheet, playedOrder, state.bend, state.even);
  made = run.made;
  played = run.played;
  starts = run.starts;
  state.anim %= played.length;
}

// The frames played for `animal`: its chosen poses with in-betweens.
function buildRun(animal: ViewerId, sheet: Sheet, poses: number[], bend: boolean, even: boolean) {
  const chosen = poses.map((i) => sheet.raw[i]);
  const count = poses.length * STEPS_PER_POSE;
  const { traced } = sheet;
  if (bend && traced) {
    if (traced.order.join() === poses.join()) {
      return { made: "motion-traced" as const, played: traced.frames, starts: traced.starts };
    }
    return {
      made: "cross-faded (order changed: rerun tools/motion_inbetweens.py)" as const,
      played: evenPace(chosen, count, even),
      starts: paceStarts(chosen, count, even),
    };
  }
  const bentRun =
    bend && BENDS.has(animal)
      ? bentInbetweens(chosen, count, even, info(animal).faceRight, BEND_OPTIONS[animal])
      : null;
  if (bentRun) {
    return { made: "bent along the body" as const, played: bentRun.frames, starts: bentRun.starts };
  }
  const starts = paceStarts(chosen, count, even);
  return bend && !ON_BLACK.has(animal) && !CROSS_FADE.has(animal)
    ? {
        made: "outline morphed" as const,
        played: morphInbetweens(chosen, starts, count, SWITCH_THIN.has(animal) ? "switch" : "fade"),
        starts,
      }
    : { made: "cross-faded" as const, played: evenPace(chosen, count, even), starts };
}

// ---------- saving for the game ----------
let saving = "";

// One animal's swim cycle as the game plays it: the frames cropped to what they
// show, laid out on a sheet, and the cycle's length at the speed chosen here.
async function bake(animal: ViewerId) {
  const sheet = await ensureSheet(animal);
  const frames = buildRun(animal, sheet, savedOrder(animal, sheet), true, true).played;
  const { width: w, height: h } = frames[0];
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (const frame of frames) {
    const d = get2d(frame, { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    for (let p = 0; p < w * h; p++) {
      if (d[p * 4 + 3] < 4) continue;
      const x = p % w;
      const y = (p - x) / w;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  x0 = Math.max(0, x0 - 2);
  y0 = Math.max(0, y0 - 2);
  const fw = Math.min(w, x1 + 3) - x0;
  const fh = Math.min(h, y1 + 3) - y0;
  // Close to square, which keeps the sheet well inside image size limits.
  const cols = Math.max(1, Math.round(Math.sqrt((frames.length * fh) / fw)));
  const rows = Math.ceil(frames.length / cols);
  const out = document.createElement("canvas");
  out.width = cols * fw;
  out.height = rows * fh;
  const g = get2d(out);
  frames.forEach((frame, i) => {
    g.drawImage(frame, x0, y0, fw, fh, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh);
  });
  const blob = await new Promise<Blob | null>((done) => out.toBlob(done, "image/webp", 0.92));
  if (!blob) throw new Error(`Could not encode ${animal}`);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return {
    id: animal,
    cols,
    rows,
    frames: frames.length,
    beat: BASE_BEAT[animal] / speedOf(animal),
    webp: btoa(binary),
  };
}

// Writes the animals' sheets into the game (through the dev server, see vite.config.ts).
async function saveForGame(animals: ViewerId[]) {
  const baked = [];
  for (const [k, animal] of animals.entries()) {
    saving = `Saving for the game: ${animal} (${k + 1} of ${animals.length})…`;
    await new Promise((done) => setTimeout(done, 30));
    baked.push(await bake(animal));
  }
  saving = "Writing the sheets…";
  const response = await fetch("/__animal-sheets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sheets: baked }),
  });
  saving = response.ok ? `Saved for the game: ${animals.join(", ")}` : await response.text();
}

// The cell of the sheet being shown at playing position `anim`.
function cellAt(anim: number) {
  let k = 0;
  while (k < starts.length - 2 && starts[k + 1] <= anim) k++;
  return playedOrder[k];
}

// "4–32, 35–47" for a list of 0-based cells, shown 1-based.
function ranges(cells: number[]) {
  const parts: string[] = [];
  for (let i = 0; i < cells.length; i++) {
    let j = i;
    while (j + 1 < cells.length && cells[j + 1] === cells[j] + 1) j++;
    parts.push(j > i ? `${cells[i] + 1}–${cells[j] + 1}` : `${cells[i] + 1}`);
    i = j;
  }
  return parts.join(", ");
}

// ---------- animal buttons ----------
const BUTTONS = { x: PANEL.x, y: 168, w: 73, h: 34, gap: 3 };
function buttonAt(x: number, y: number) {
  if (y < BUTTONS.y || y >= BUTTONS.y + BUTTONS.h) return -1;
  const i = Math.floor((x - BUTTONS.x) / (BUTTONS.w + BUTTONS.gap));
  return i >= 0 && i < VIEWER_IDS.length ? i : -1;
}
function drawButtons() {
  ctx.font = "600 15px system-ui, sans-serif";
  VIEWER_IDS.forEach((animal, i) => {
    const x = BUTTONS.x + i * (BUTTONS.w + BUTTONS.gap);
    const on = animal === id;
    ctx.fillStyle = on ? "#7dfcff" : "rgba(0,20,40,0.75)";
    ctx.fillRect(x, BUTTONS.y, BUTTONS.w, BUTTONS.h);
    ctx.strokeStyle = "rgba(216,245,255,0.4)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, BUTTONS.y, BUTTONS.w, BUTTONS.h);
    ctx.fillStyle = on ? "#00202a" : "#d8f5ff";
    const tw = ctx.measureText(animal).width;
    ctx.fillText(animal, x + (BUTTONS.w - tw) / 2, BUTTONS.y + 23);
  });
}

// ---------- the sheet ----------
function sheetLayout(sheet: Sheet) {
  const { cols, rows } = sheet;
  const scale = Math.min(PANEL.w / sheet.image.naturalWidth, PANEL.h / sheet.image.naturalHeight);
  const w = sheet.image.naturalWidth * scale;
  const h = sheet.image.naturalHeight * scale;
  return { x: PANEL.x, y: PANEL.y, w, h, cellW: w / cols, cellH: h / rows };
}

function cellRect(sheet: Sheet, i: number) {
  const l = sheetLayout(sheet);
  const { cols, cells } = sheet;
  if (cells) {
    const scale = l.w / sheet.image.naturalWidth;
    const c = cells[i];
    return { x: l.x + c.x * scale, y: l.y + c.y * scale, w: c.w * scale, h: c.h * scale };
  }
  return {
    x: l.x + (i % cols) * l.cellW,
    y: l.y + Math.floor(i / cols) * l.cellH,
    w: l.cellW,
    h: l.cellH,
  };
}

function drawSheet(sheet: Sheet, current: number) {
  const l = sheetLayout(sheet);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(l.x, l.y, l.w, l.h);
  ctx.drawImage(sheet.image, l.x, l.y, l.w, l.h);
  const list = picking ?? order;
  const position = new Map(list.map((cell, k) => [cell, k + 1]));
  ctx.font = "700 14px system-ui, sans-serif";
  for (let i = 0; i < sheet.raw.length; i++) {
    const r = cellRect(sheet, i);
    const at = position.get(i);
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    if (at === undefined) {
      ctx.fillStyle = "rgba(0,8,20,0.7)";
      ctx.fillRect(r.x, r.y, r.w, r.h);
      if (!picking) {
        ctx.strokeStyle = "#ff6a6a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r.x + 5, r.y + 5);
        ctx.lineTo(r.x + r.w - 5, r.y + r.h - 5);
        ctx.moveTo(r.x + r.w - 5, r.y + 5);
        ctx.lineTo(r.x + 5, r.y + r.h - 5);
        ctx.stroke();
      }
    } else {
      // Play position, so the order can be read off the sheet.
      const label = String(at);
      const tw = ctx.measureText(label).width + 8;
      ctx.fillStyle = picking ? "#ffd17d" : "rgba(0,20,40,0.8)";
      ctx.fillRect(r.x + 2, r.y + 2, tw, 18);
      ctx.fillStyle = picking ? "#1a1000" : "#d8f5ff";
      ctx.fillText(label, r.x + 6, r.y + 16);
    }
    // Sheet cell number in the corner.
    ctx.fillStyle = "rgba(216,245,255,0.55)";
    ctx.font = "500 11px system-ui, sans-serif";
    ctx.fillText(`#${i + 1}`, r.x + r.w - 26, r.y + r.h - 4);
    ctx.font = "700 14px system-ui, sans-serif";
  }
  if (!picking && current >= 0) {
    const r = cellRect(sheet, current);
    ctx.strokeStyle = "#7dfcff";
    ctx.lineWidth = 3;
    ctx.strokeRect(r.x - 1.5, r.y - 1.5, r.w + 3, r.h + 3);
  }
}

canvas.addEventListener("pointerdown", (event) => {
  const dpr = canvas.width / canvas.clientWidth;
  const x = (event.offsetX * dpr - viewport.offX) / viewport.viewScale;
  const y = (event.offsetY * dpr - viewport.offY) / viewport.viewScale;
  const button = buttonAt(x, y);
  if (button >= 0) {
    load(VIEWER_IDS[button]);
    return;
  }
  const sheet = sheets.get(id);
  if (!sheet) return;
  const l = sheetLayout(sheet);
  if (x < l.x || y < l.y || x >= l.x + l.w || y >= l.y + l.h) return;
  const cell = sheet.cells
    ? sheet.raw.findIndex((_, i) => {
        const r = cellRect(sheet, i);
        return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
      })
    : Math.floor((y - l.y) / l.cellH) * sheet.cols + Math.floor((x - l.x) / l.cellW);
  if (cell < 0 || cell >= sheet.raw.length) return;
  if (picking) {
    const at = picking.indexOf(cell);
    if (at >= 0) picking.splice(at, 1);
    else picking.push(cell);
    return;
  }
  const at = order.indexOf(cell);
  if (at >= 0) {
    if (order.length > 2) order.splice(at, 1);
  } else {
    // Back in after the nearest earlier cell that plays, or first.
    let k = order.length - 1;
    while (k >= 0 && order[k] > cell) k--;
    order.splice(k + 1, 0, cell);
  }
  rebuild();
});

addEventListener("keydown", (event) => {
  const n = played.length || 1;
  if (event.code === "Space") state.paused = !state.paused;
  else if (event.code === "ArrowRight" || event.code === "ArrowLeft") {
    // Step to the next or previous sheet frame in the play order.
    const k = order.indexOf(cellAt(state.anim));
    const next = (k + (event.code === "ArrowRight" ? 1 : -1) + order.length) % order.length;
    state.anim = starts[next] % n;
  } else if (event.code === "KeyS") {
    state.speed = (state.speed + 1) % SPEEDS.length;
    localStorage.setItem(speedKey(), String(SPEEDS[state.speed]));
  } else if (event.code === "KeyZ") state.zoom = (state.zoom + 1) % ZOOMS.length;
  else if (event.code === "KeyB") state.blend = !state.blend;
  else if (event.code === "KeyX") {
    const chosen = event.shiftKey ? SAVED : SAVED.filter((animal) => animal === id);
    if (!chosen.length) saving = `The game does not use the ${id} from here yet.`;
    else {
      void saveForGame(chosen).catch((error: unknown) => {
        saving = `Saving failed: ${String(error)}`;
      });
    }
  } else if (event.code === "KeyW") {
    state.bend = !state.bend;
    rebuild();
  } else if (event.code === "KeyG") {
    state.wiggle = !state.wiggle;
    rebuild();
  } else if (event.code === "KeyE") {
    state.even = !state.even;
    rebuild();
  } else if (event.code === "KeyN") {
    load(VIEWER_IDS[(VIEWER_IDS.indexOf(id) + 1) % VIEWER_IDS.length]);
  } else if (event.code === "KeyD") {
    const sheet = sheets.get(id);
    if (sheet) {
      picking = null;
      order = sheetOrder(sheet.raw.length);
      rebuild();
    }
  } else if (event.code === "KeyR") {
    if (!picking) {
      before = order;
      picking = [];
    } else {
      order = picking.length >= 2 ? picking : before;
      picking = null;
      rebuild();
    }
  } else if (event.code === "Escape" && picking) {
    picking = null;
  } else return;
  event.preventDefault();
});

// Width to draw a pose at so the body is as long on screen as the game draws it.
const bodyShare = new Map<HTMLCanvasElement, number>();
function shareOf(frame: HTMLCanvasElement) {
  let share = bodyShare.get(frame);
  if (share === undefined) {
    const [left, right] = bodySpan(frame);
    share = Math.max(1, right - left) / frame.width;
    bodyShare.set(frame, share);
  }
  return share;
}
function drawWidth(pose: HTMLCanvasElement) {
  const d = def();
  const game =
    id === "eel"
      ? eelFrames[0]
      : id in animalFrames
        ? animalFrames[id as AnimalId]?.[0]
        : undefined;
  if (!game) return d.size;
  const gameWidth = (d.size * game.width) / Math.max(game.width, game.height);
  return (gameWidth * shareOf(game)) / shareOf(sheets.get(id)?.raw[0] ?? pose);
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#050505";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(viewport.viewScale, 0, 0, viewport.viewScale, viewport.offX, viewport.offY);
  // The water at the middle of the animal's depth range, capped where it turns dark.
  const d = def();
  const [top, bottom] = waterColor(Math.min(600, (d.min + d.max) / 2));
  const water = ctx.createLinearGradient(0, 0, 0, H);
  water.addColorStop(0, `rgb(${top})`);
  water.addColorStop(1, `rgb(${bottom})`);
  ctx.fillStyle = ON_BLACK.has(id) ? "#000" : water;
  ctx.fillRect(0, 0, W, H);

  drawButtons();
  ctx.fillStyle = "#d8f5ff";
  ctx.font = "600 24px system-ui, sans-serif";
  const sheet = sheets.get(id);
  if (saving) ctx.fillText(saving, 60, 960);
  if (smoothing) ctx.fillText("Smoothing the in-betweens…", ANIMAL_AT.x - 150, ANIMAL_AT.y - 220);
  if (!sheet || !played.length) {
    ctx.fillText(sheet ? "" : `Loading ${id}…`, 60, 70);
    return;
  }
  const current = cellAt(state.anim);

  const width = drawWidth(played[0]) * ZOOMS[state.zoom];
  ctx.save();
  ctx.shadowColor = "rgb(120,233,223)";
  ctx.shadowBlur = ON_BLACK.has(id) ? 0 : 10;
  drawAnimal(
    played,
    state.blend ? state.anim : Math.floor(state.anim),
    ANIMAL_AT.x,
    ANIMAL_AT.y,
    width,
    0,
    d.faceRight,
    state.blend,
  );
  ctx.restore();
  drawSheet(sheet, current);

  const off = sheet.raw.map((_, i) => i).filter((i) => !order.includes(i));
  const lines = picking
    ? [
        `NEW ORDER for ${id}: click the cells in the order they should play (${picking.length} picked).`,
        "Click a picked cell again to take it out.   R: done   Esc: cancel",
      ]
    : [
        `${id} (original Meshy sheet)   pose #${current + 1}   ${order.length} of ${sheet.raw.length} poses on   beat ${(beat() / SPEEDS[state.speed]).toFixed(1)} s${state.paused ? "   (paused)" : ""}`,
        `Speed ${SPEEDS[state.speed]}×   Zoom ${ZOOMS[state.zoom]}×   Cross-fade ${state.blend ? "on" : "off"}   Even pace ${state.even ? "on" : "off"}   Wiggle ${state.wiggle ? "on" : "off"}   In-betweens ${made}`,
        "Click a cell: off / on   R: pick a new order   D: sheet order   N or the buttons: animal   X: save for the game (Shift+X: all)",
        "Space pause · ← → step · S speed · Z zoom · B cross-fade · E even pace · G wiggle · W smoothed / cross-fade",
      ];
  lines.forEach((line, i) => ctx.fillText(line, 60, 56 + i * 34));
  ctx.font = "500 18px system-ui, sans-serif";
  const orderText = `Order: ${ranges(order)}`;
  ctx.fillText(orderText.length > 150 ? `${orderText.slice(0, 147)}…` : orderText, 60, 1000);
  ctx.fillText(`Off: ${off.length ? ranges(off) : "none"}`, 60, 1030);
}

let last = performance.now();
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000) * SPEEDS[state.speed];
  last = now;
  if (!state.paused && played.length && !picking) {
    state.anim = (state.anim + (dt * played.length) / beat()) % played.length;
  }
  draw();
  requestAnimationFrame(loop);
}
load(id);
requestAnimationFrame(loop);
