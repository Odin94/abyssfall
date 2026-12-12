// In-between frames for long-bodied animals (whales, orcas) that bend as they swim.
// A cross-fade shows two half-transparent tails mid-way. Instead, each pose's centre
// line is traced from head to tail, the two lines are blended by angle, and both
// poses are bent onto the blended line before mixing them, so the tail and flukes
// really sit between the two poses.
import { get2d } from "../platform/canvas.ts";

type Point = [number, number];

export interface Spine {
  // Evenly spaced points from the head end to the tail end, past both tips.
  points: Point[];
  // Heading of each segment between neighbouring points, in radians.
  headings: number[];
  // Length of each segment.
  lengths: number[];
  // Direction of the line at each point.
  angles: number[];
  // Half the body's greatest thickness.
  half: number;
}

const SAMPLES = 48;

// How thin details (fin rays, antennae, filaments) get from one pose to the next:
// faded across, switched over halfway (so a moving antenna never shows twice), or
// left to the outline morph (the orca, as first approved).
export type Thin = "fade" | "switch" | "none";
export interface BendOptions {
  // Bend everything the animal reaches out to, drawn as solid colour and opacity
  // images; without it, a band about twice the body's thickness around the line.
  reachAll: boolean;
  thin: Thin;
}
const ACROSS = 6;
// How far past its edges each mesh triangle is drawn, so neighbours overlap fully.
export let SEAM = 1;
export function setSeam(px: number) {
  SEAM = px;
}

function opacity(frame: HTMLCanvasElement) {
  const { width: w, height: h } = frame;
  const d = get2d(frame, { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const a = new Uint8Array(w * h);
  for (let p = 0; p < a.length; p++) a[p] = d[p * 4 + 3];
  return a;
}

// A small binary heap of pixel indices, cheapest first, for the path searches.
function heap() {
  const ids: number[] = [];
  const keys: number[] = [];
  const swap = (i: number, j: number) => {
    [ids[i], ids[j]] = [ids[j], ids[i]];
    [keys[i], keys[j]] = [keys[j], keys[i]];
  };
  return {
    get size() {
      return ids.length;
    },
    push(id: number, key: number) {
      ids.push(id);
      keys.push(key);
      let i = ids.length - 1;
      while (i > 0 && keys[(i - 1) >> 1] > keys[i]) {
        swap(i, (i - 1) >> 1);
        i = (i - 1) >> 1;
      }
    },
    pop() {
      const top = ids[0];
      const key = keys[0];
      const lastId = ids.pop() ?? 0;
      const lastKey = keys.pop() ?? 0;
      if (ids.length) {
        ids[0] = lastId;
        keys[0] = lastKey;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          const r = l + 1;
          let m = i;
          if (l < ids.length && keys[l] < keys[m]) m = l;
          if (r < ids.length && keys[r] < keys[m]) m = r;
          if (m === i) break;
          swap(i, m);
          i = m;
        }
      }
      return [top, key];
    },
  };
}

const STEPS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

// Cheapest paths over the body from the pixels `from`, each step costing its length times
// `cost` of the pixel stepped onto. Returns the total cost to every pixel and the
// pixel each path came from.
function paths(
  inside: Uint8Array,
  w: number,
  h: number,
  from: number[],
  cost: (p: number) => number,
) {
  const total = new Float64Array(w * h).fill(Infinity);
  const came = new Int32Array(w * h).fill(-1);
  const queue = heap();
  for (const p of from) {
    total[p] = 0;
    queue.push(p, 0);
  }
  while (queue.size) {
    const [p, key] = queue.pop();
    if (key > total[p]) continue;
    const x = p % w;
    const y = (p - x) / w;
    for (const [dx, dy, len] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const q = ny * w + nx;
      if (!inside[q]) continue;
      const k = key + len * cost(q);
      if (k < total[q]) {
        total[q] = k;
        came[q] = p;
        queue.push(q, k);
      }
    }
  }
  return { total, came };
}

// The middle line of the body, from the snout tip to the tip of the tail. Every
// body pixel knows how far it is from the edge; the line is the cheapest path from
// the snout to the farthest point of the body, where deep pixels are cheap and
// pixels near the edge dear. So it keeps to the middle of the body through any bend
// and does not stray into the fins (flippers, the dorsal fin, flukes), which are thin.
export function traceLine(
  frame: HTMLCanvasElement,
  headRight: boolean,
): { line: Point[]; half: number } | null {
  const { width: w, height: h } = frame;
  const a = opacity(frame);
  const n = w * h;
  const inside = new Uint8Array(n);
  for (let p = 0; p < n; p++) inside[p] = a[p] > 110 ? 1 : 0;
  // The snout tip: the body pixel farthest towards the head side, taking the middle
  // of the pixels within 2 px of that edge.
  let edgeX = headRight ? -1 : w;
  for (let p = 0; p < n; p++) {
    if (!inside[p]) continue;
    const x = p % w;
    edgeX = headRight ? Math.max(edgeX, x) : Math.min(edgeX, x);
  }
  if (edgeX < 0 || edgeX >= w) return null;
  const tips: number[] = [];
  for (let p = 0; p < n; p++) {
    if (inside[p] && Math.abs((p % w) - edgeX) <= 2) tips.push(p);
  }
  tips.sort((p, q) => Math.floor(p / w) - Math.floor(q / w));
  const snout = tips[tips.length >> 1];
  // The tail tip: the body pixel farthest from the snout, going over the body.
  const reach = paths(inside, w, h, [snout], () => 1);
  let tail = snout;
  for (let p = 0; p < n; p++)
    if (reach.total[p] < Infinity && reach.total[p] > reach.total[tail]) tail = p;
  if (reach.total[tail] < 20) return null;
  const deep = nearest(inside, w, h, false).dist;
  const middle = paths(inside, w, h, [snout], (p) => 1 / (deep[p] * deep[p]));
  const route = (end: number) => {
    const out: number[] = [];
    for (let p = end; p >= 0; p = middle.came[p]) out.push(p);
    return out.reverse();
  };
  const main = route(tail);
  // A forked tail (flukes, a split tail fin): the farthest point well off the line
  // to the first tip is the other lobe. The line then ends where the two routes part
  // (the notch) and runs from there to halfway between the two tips, so it ends in
  // the same place whichever lobe happens to reach farther in a pose.
  const longest = reach.total[tail];
  const off = paths(inside, w, h, main, () => 1).total;
  let other = -1;
  for (let p = 0; p < n; p++) {
    if (!inside[p] || off[p] < 0.08 * longest || reach.total[p] < 0.8 * longest) continue;
    if (other < 0 || reach.total[p] > reach.total[other]) other = p;
  }
  const traced: Point[] = [];
  const at = (p: number): Point => [p % w, Math.floor(p / w)];
  let lobes: Point | null = null;
  if (other >= 0) {
    const onMain = new Set(main);
    let fork = other;
    while (fork >= 0 && !onMain.has(fork)) fork = middle.came[fork];
    const cut = main.indexOf(fork);
    if (cut > main.length * 0.5) {
      main.length = cut + 1;
      const [ax, ay] = at(tail);
      const [bx, by] = at(other);
      lobes = [(ax + bx) / 2, (ay + by) / 2];
    }
  }
  for (const p of main) traced.push(at(p));
  if (traced.length < 10) return null;
  let half = 0;
  for (const [x, y] of traced) half = Math.max(half, deep[y * w + x]);
  // Smooth out the pixel steps so the line does not wobble.
  let line = traced;
  for (let pass = 0; pass < 3; pass++) {
    line = line.map((point, i) => {
      const r = Math.min(4, i, line.length - 1 - i);
      if (r === 0) return point;
      let x = 0;
      let y = 0;
      for (let j = i - r; j <= i + r; j++) {
        x += line[j][0];
        y += line[j][1];
      }
      return [x / (2 * r + 1), y / (2 * r + 1)];
    });
  }
  // On to the middle of a forked tail, then a little past both ends, so the
  // outline lies within reach of the line.
  if (lobes) line.push(lobes);
  const tailDir = direction(line.at(-2) ?? line[0], line.at(-1) ?? line[0]);
  const headDir = direction(line[5] ?? line[0], line[0]);
  const tip = line.at(-1) ?? line[0];
  line = [
    [line[0][0] + headDir[0] * 4, line[0][1] + headDir[1] * 4],
    ...line,
    [tip[0] + tailDir[0] * 4, tip[1] + tailDir[1] * 4],
  ];
  return { line, half };
}

function direction(from: Point, to: Point): Point {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}

// SAMPLES points `spacing` apart along a polyline from its head end. A point on the
// body is about as far from the snout in every pose, so points with the same number
// mark the same part of the animal. Past the end, the line carries straight on.
function resample(line: Point[], spacing: number, half: number): Spine {
  const cumulative = [0];
  for (let i = 1; i < line.length; i++) {
    cumulative.push(
      cumulative[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]),
    );
  }
  const points: Point[] = [];
  let k = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const s = i * spacing;
    while (k < line.length - 2 && cumulative[k + 1] < s) k++;
    const span = cumulative[k + 1] - cumulative[k] || 1;
    const t = Math.max(0, (s - cumulative[k]) / span);
    points.push([
      line[k][0] + (line[k + 1][0] - line[k][0]) * t,
      line[k][1] + (line[k + 1][1] - line[k][1]) * t,
    ]);
  }
  const headings = points
    .slice(1)
    .map((p, i) => Math.atan2(p[1] - points[i][1], p[0] - points[i][0]));
  return build(
    points[0],
    headings,
    headings.map(() => spacing),
    half,
  );
}

// Total length of a polyline.
function lengthOf(line: Point[]) {
  let total = 0;
  for (let i = 1; i < line.length; i++) {
    total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  }
  return total;
}

// Centre lines for a set of poses, all with the same spacing, so they match point
// for point. Null when a pose has no clear long body to follow.
export function traceSpines(poses: HTMLCanvasElement[], headRight: boolean) {
  const traced = poses.map((pose) => traceLine(pose, headRight));
  if (traced.some((t) => !t)) return null;
  const lines = traced as { line: Point[]; half: number }[];
  const lengths = lines.map((t) => lengthOf(t.line)).sort((x, y) => x - y);
  const spacing = lengths[Math.floor(lengths.length / 2)] / (SAMPLES - 1);
  return lines.map((t) => resample(t.line, spacing, t.half));
}

// A line given by its start and the heading and length of each of its segments.
// Every line is built this way, so a blend part 0 of the way is exactly the first.
function build(start: Point, headings: number[], lengths: number[], half: number): Spine {
  const points: Point[] = [start];
  headings.forEach((heading, i) => {
    const [x, y] = points.at(-1) ?? start;
    points.push([x + Math.cos(heading) * lengths[i], y + Math.sin(heading) * lengths[i]]);
  });
  // At each point, the average direction of the segments around it, over a wide
  // stretch: the mesh's cross-lines then turn gently through a bend and can reach
  // the whole body on its inside without folding over.
  const angles = points.map((_, i) => {
    let sx = 0;
    let sy = 0;
    for (let j = Math.max(0, i - 6); j <= Math.min(headings.length - 1, i + 5); j++) {
      sx += Math.cos(headings[j]);
      sy += Math.sin(headings[j]);
    }
    return Math.atan2(sy, sx);
  });
  return { points, headings, lengths, angles, half };
}

// The line at part `t` of the way from pose 1 to pose 2, on a smooth curve through
// poses 0 to 3 (cubic Hermite, with each pose's speed taken from its neighbours and
// the time given to each step), so the body swings through every pose without a
// sudden change of speed or direction.
function curveSpine(
  s0: Spine,
  s1: Spine,
  s2: Spine,
  s3: Spine,
  [t0, t1, t2]: number[],
  t: number,
): Spine {
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
  const h10 = t ** 3 - 2 * t ** 2 + t;
  const h01 = -2 * t ** 3 + 3 * t ** 2;
  const h11 = t ** 3 - t ** 2;
  const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  // Values relative to pose 1, so angles never jump across a full turn.
  const curve = (v0: number, v1: number, v2: number, v3: number) => {
    const m1 = ((v2 - v0) / (t0 + t1)) * t1;
    const m2 = ((v3 - v1) / (t1 + t2)) * t1;
    return h00 * v1 + h10 * m1 + h01 * v2 + h11 * m2;
  };
  const headings = s1.headings.map((h1, i) => {
    const d0 = -turn(s0.headings[i], h1);
    const d2 = turn(h1, s2.headings[i]);
    const d3 = d2 + turn(s2.headings[i], s3.headings[i]);
    return h1 + curve(d0, 0, d2, d3);
  });
  const lengths = s1.lengths.map((l, i) =>
    Math.max(0.1, curve(s0.lengths[i], l, s2.lengths[i], s3.lengths[i])),
  );
  const start: Point = [0, 1].map((k) =>
    curve(s0.points[0][k], s1.points[0][k], s2.points[0][k], s3.points[0][k]),
  ) as Point;
  return build(start, headings, lengths, s1.half + (s2.half - s1.half) * t);
}

// How far the animal reaches out on each side of its line, at each point along it,
// in any of the poses: fins, fin rays, legs and antennae included, so the bent
// mesh takes in every detail rather than a fixed band around the body.
function sideReach(poses: HTMLCanvasElement[], lines: Spine[]) {
  const up = Array.from({ length: SAMPLES }, () => 4);
  const down = Array.from({ length: SAMPLES }, () => 4);
  poses.forEach((pose, k) => {
    const spine = lines[k];
    const { width: w, height: h } = pose;
    const d = get2d(pose, { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const normals = spine.points.map((_, i) => normalAt(spine, i));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] < 8) continue;
        let best = 0;
        let bestD = Infinity;
        for (let i = 0; i < SAMPLES; i++) {
          const dd = (x - spine.points[i][0]) ** 2 + (y - spine.points[i][1]) ** 2;
          if (dd < bestD) {
            bestD = dd;
            best = i;
          }
        }
        const [nx, ny] = normals[best];
        const v = (x - spine.points[best][0]) * nx + (y - spine.points[best][1]) * ny;
        if (v > 0) up[best] = Math.max(up[best], v);
        else down[best] = Math.max(down[best], -v);
      }
    }
  });
  // Widen a little and spread to the neighbouring points, so the mesh edge never
  // runs right along a fin.
  const spread = (side: number[]) =>
    side.map((_, i) => {
      let m = 0;
      for (let j = Math.max(0, i - 2); j <= Math.min(SAMPLES - 1, i + 2); j++)
        m = Math.max(m, side[j]);
      return m + 3;
    });
  return { up: spread(up), down: spread(down) };
}

// How far each side of the line may reach at every point without the mesh folding
// over itself on the inside of a bend.
function reach(spines: Spine[], need: { up: number[]; down: number[] } | null) {
  const band = Math.max(...spines.map((s) => s.half)) * 1.9;
  const up = need ? [...need.up] : Array.from({ length: SAMPLES }, () => band);
  const down = need ? [...need.down] : Array.from({ length: SAMPLES }, () => band);
  for (const spine of spines) {
    for (let i = 0; i < SAMPLES; i++) {
      const i0 = Math.max(0, i - 3);
      const i1 = Math.min(SAMPLES - 1, i + 3);
      let turn = spine.angles[i1] - spine.angles[i0];
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      let span = 0;
      for (let j = i0; j < i1; j++) span += spine.lengths[j];
      const curvature = turn / (span || 1);
      if (Math.abs(curvature) < 1e-4) continue;
      const radius = 0.85 / Math.abs(curvature);
      // Positive curvature turns towards the +normal side (y points down on screen).
      if (curvature > 0) up[i] = Math.min(up[i], radius);
      else down[i] = Math.min(down[i], radius);
    }
  }
  return { up, down };
}

function normalAt(spine: Spine, i: number): Point {
  return [-Math.sin(spine.angles[i]), Math.cos(spine.angles[i])];
}

// Draws `image` bent from the shape of line `from` onto line `to`, through a mesh of
// triangles along the line: each triangle is mapped exactly by its own affine
// transform.
function bend(
  g: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  from: Spine,
  to: Spine,
  limits: { up: number[]; down: number[] },
) {
  const grid = (spine: Spine) =>
    spine.points.map((p, i) => {
      const n = normalAt(spine, i);
      return Array.from({ length: ACROSS + 1 }, (_, j) => {
        const v = -limits.down[i] + ((limits.up[i] + limits.down[i]) * j) / ACROSS;
        return [p[0] + n[0] * v, p[1] + n[1] * v] as Point;
      });
    });
  const src = grid(from);
  const dst = grid(to);
  for (let i = 0; i < SAMPLES - 1; i++) {
    for (let j = 0; j < ACROSS; j++) {
      triangle(
        g,
        image,
        src[i][j],
        src[i + 1][j],
        src[i + 1][j + 1],
        dst[i][j],
        dst[i + 1][j],
        dst[i + 1][j + 1],
      );
      triangle(
        g,
        image,
        src[i][j],
        src[i + 1][j + 1],
        src[i][j + 1],
        dst[i][j],
        dst[i + 1][j + 1],
        dst[i][j + 1],
      );
    }
  }
}

function triangle(
  g: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  s0: Point,
  s1: Point,
  s2: Point,
  d0: Point,
  d1: Point,
  d2: Point,
) {
  const ux = s1[0] - s0[0];
  const uy = s1[1] - s0[1];
  const vx = s2[0] - s0[0];
  const vy = s2[1] - s0[1];
  const det = ux * vy - vx * uy;
  if (Math.abs(det) < 1e-6) return;
  const Ux = d1[0] - d0[0];
  const Uy = d1[1] - d0[1];
  const Vx = d2[0] - d0[0];
  const Vy = d2[1] - d0[1];
  const a = (Ux * vy - Vx * uy) / det;
  const c = (Vx * ux - Ux * vx) / det;
  const b = (Uy * vy - Vy * uy) / det;
  const d = (Vy * ux - Uy * vx) / det;
  const e = d0[0] - a * s0[0] - c * s0[1];
  const f = d0[1] - b * s0[0] - d * s0[1];
  // Push every edge of the clip out by SEAM px so neighbouring triangles overlap and
  // leave no seam: each corner moves out along the line halving its angle, as far
  // as that takes both of its edges (capped, so needle-thin corners stay short).
  const corners = [d0, d1, d2];
  const [p0, p1, p2] = corners.map((p, i) => {
    const prev = corners[(i + 2) % 3];
    const next = corners[(i + 1) % 3];
    const e1 = direction(p, prev);
    const e2 = direction(p, next);
    const bx = e1[0] + e2[0];
    const by = e1[1] + e2[1];
    const bl = Math.hypot(bx, by) || 1;
    const halfAngle = Math.acos(Math.max(-1, Math.min(1, e1[0] * e2[0] + e1[1] * e2[1]))) / 2;
    const out = Math.min(SEAM * 4, SEAM / Math.max(0.05, Math.sin(halfAngle)));
    return [p[0] - (bx / bl) * out, p[1] - (by / bl) * out] as Point;
  });
  g.save();
  g.beginPath();
  g.moveTo(p0[0], p0[1]);
  g.lineTo(p1[0], p1[1]);
  g.lineTo(p2[0], p2[1]);
  g.closePath();
  g.clip();
  g.transform(a, b, c, d, e, f);
  g.drawImage(image, 0, 0);
  g.restore();
}

function blank(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// The frame part `t` of the way from pose a to pose b.
function between(
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  sa: Spine,
  sb: Spine,
  mid: Spine,
  t: number,
  need: { up: number[]; down: number[] } | null,
  options: BendOptions,
) {
  const { width: w, height: h } = a;
  const out = blank(w, h);
  const g = get2d(out);
  if (t < 0.002) {
    g.drawImage(a, 0, 0);
    return out;
  }
  const limits = reach([sa, sb, mid], need);
  const bent = (pose: HTMLCanvasElement, from: Spine) => {
    if (options.reachAll) return bentPose(pose, from, mid, limits);
    const c = blank(w, h);
    bend(get2d(c), pose, from, mid, limits);
    return get2d(c, { willReadFrequently: true }).getImageData(0, 0, w, h);
  };
  g.putImageData(morph(bent(a, sa), bent(b, sb), t, options.thin), 0, 0);
  return out;
}

// A pose split into two solid images, its colour (spread out past the edge, so the
// edge does not pick up black when resampled) and its opacity as grey. Bent as solid
// images, the slight overlaps between mesh triangles cannot add up, as they would on
// faint fin rays and antennae.
const solidParts = new WeakMap<HTMLCanvasElement, [HTMLCanvasElement, HTMLCanvasElement]>();
function solidOf(pose: HTMLCanvasElement) {
  let found = solidParts.get(pose);
  if (found) return found;
  const { width: w, height: h } = pose;
  const src = get2d(pose, { willReadFrequently: true }).getImageData(0, 0, w, h);
  const seen = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) seen[p] = src.data[p * 4 + 3] >= 8 ? 1 : 0;
  const from = nearest(seen, w, h, true).idx;
  const colour = new ImageData(w, h);
  const alpha = new ImageData(w, h);
  for (let p = 0; p < w * h; p++) {
    const q = Math.max(0, from[p]);
    for (let c = 0; c < 3; c++) {
      colour.data[p * 4 + c] = src.data[q * 4 + c];
      alpha.data[p * 4 + c] = src.data[p * 4 + 3];
    }
    colour.data[p * 4 + 3] = 255;
    alpha.data[p * 4 + 3] = 255;
  }
  const toCanvas = (image: ImageData) => {
    const c = blank(w, h);
    get2d(c).putImageData(image, 0, 0);
    return c;
  };
  found = [toCanvas(colour), toCanvas(alpha)];
  solidParts.set(pose, found);
  return found;
}

function bentPose(
  pose: HTMLCanvasElement,
  from: Spine,
  to: Spine,
  limits: { up: number[]; down: number[] },
) {
  const { width: w, height: h } = pose;
  const [colour, alpha] = solidOf(pose);
  const read = (image: HTMLCanvasElement) => {
    const c = blank(w, h);
    bend(get2d(c), image, from, to, limits);
    return get2d(c, { willReadFrequently: true }).getImageData(0, 0, w, h);
  };
  const out = read(colour);
  const a = read(alpha).data;
  // Opacity: the bent grey, times how much of the pixel the mesh covers.
  for (let p = 0; p < w * h; p++) out.data[p * 4 + 3] = (a[p * 4] * a[p * 4 + 3]) / 255;
  return out;
}

// For every pixel, the nearest pixel that is (want = true) or is not (want = false)
// part of the body, and the distance to it: a two-pass sweep that hands each
// pixel's nearest point on to its neighbours.
function nearest(inside: Uint8Array, w: number, h: number, want: boolean) {
  const n = w * h;
  const idx = new Int32Array(n).fill(-1);
  const dist = new Float32Array(n).fill(1e9);
  for (let p = 0; p < n; p++) {
    if ((inside[p] === 1) === want) {
      idx[p] = p;
      dist[p] = 0;
    }
  }
  const offer = (p: number, x: number, y: number, q: number) => {
    const c = idx[q];
    if (c < 0) return;
    const dx = (c % w) - x;
    const dy = Math.floor(c / w) - y;
    const d = dx * dx + dy * dy;
    if (d < dist[p]) {
      dist[p] = d;
      idx[p] = c;
    }
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (x > 0) offer(p, x, y, p - 1);
      if (y > 0) {
        offer(p, x, y, p - w);
        if (x > 0) offer(p, x, y, p - w - 1);
        if (x < w - 1) offer(p, x, y, p - w + 1);
      }
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const p = y * w + x;
      if (x < w - 1) offer(p, x, y, p + 1);
      if (y < h - 1) {
        offer(p, x, y, p + w);
        if (x < w - 1) offer(p, x, y, p + w + 1);
        if (x > 0) offer(p, x, y, p + w - 1);
      }
    }
  }
  for (let p = 0; p < n; p++) dist[p] = Math.sqrt(dist[p]);
  return { idx, dist };
}

// How far each pixel is outside the body's edge (negative inside), to a fraction of
// a pixel along the soft edge, and each pixel's colour, taken from the nearest body
// pixel where it lies outside.
function shapeOf(image: ImageData) {
  const { data: d, width: w, height: h } = image;
  const n = w * h;
  const inside = new Uint8Array(n);
  for (let p = 0; p < n; p++) inside[p] = d[p * 4 + 3] >= 128 ? 1 : 0;
  // Gaps up to two pixels wide with body on both sides (across, down or diagonally)
  // are cracks, not water: count them as body.
  const crack = new Uint8Array(n);
  const solidAt = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && inside[y * w + x];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (inside[y * w + x]) continue;
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ]) {
        const ahead = solidAt(x + dx, y + dy) || solidAt(x + 2 * dx, y + 2 * dy);
        const behind = solidAt(x - dx, y - dy) || solidAt(x - 2 * dx, y - 2 * dy);
        if (ahead && behind) {
          crack[y * w + x] = 1;
          break;
        }
      }
    }
  }
  for (let p = 0; p < n; p++) if (crack[p]) inside[p] = 1;
  const toBody = nearest(inside, w, h, true);
  const toWater = nearest(inside, w, h, false);
  const edge = new Float32Array(n);
  const colour = new Uint8ClampedArray(n * 3);
  // Opacity carried along with the colour: a filled crack counts as solid, and a
  // pixel the outline grows over takes the opacity of the body it grew from (so a
  // see-through jelly stays see-through).
  const carried = new Float32Array(n);
  // Thin details (fin rays, antennae, filaments): no part of the body within 3 px is
  // more than 2.5 px from the water.
  const depthNear = new Float32Array(n);
  for (let p = 0; p < n; p++) depthNear[p] = inside[p] ? toWater.dist[p] : 0;
  const thin = new Uint8Array(n);
  const across = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = Math.max(0, x - 3); k <= Math.min(w - 1, x + 3); k++)
        m = Math.max(m, depthNear[y * w + k]);
      across[y * w + x] = m;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = Math.max(0, y - 3); k <= Math.min(h - 1, y + 3); k++)
        m = Math.max(m, across[k * w + x]);
      thin[y * w + x] = m <= 2.5 ? 1 : 0;
    }
  }
  for (let p = 0; p < n; p++) {
    const a = d[p * 4 + 3] / 255;
    // Only pixels at the true edge, next to open water, may be partly see-through;
    // gaps deeper inside (mesh seams, specks left from the green screen) are filled.
    const atEdge = !crack[p] && (inside[p] ? toWater.dist[p] <= 1.5 : toBody.dist[p] <= 1.5);
    if (atEdge && a > 0.02 && a < 0.98) edge[p] = 0.5 - a;
    else edge[p] = inside[p] ? 0.5 - toWater.dist[p] : toBody.dist[p] - 0.5;
    let from = a > 0.02 ? p : Math.max(0, toBody.idx[p]);
    if (crack[p]) {
      // A filled crack takes the colour of its most solid neighbour.
      const x = p % w;
      const y = (p - x) / w;
      let best = -1;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const q = (y + dy) * w + x + dx;
          if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
          if (d[q * 4 + 3] > best) {
            best = d[q * 4 + 3];
            from = q;
          }
        }
      }
    }
    carried[p] = crack[p] ? 1 : d[from * 4 + 3] / 255;
    colour[p * 3] = d[from * 4];
    colour[p * 3 + 1] = d[from * 4 + 1];
    colour[p * 3 + 2] = d[from * 4 + 2];
  }
  return { edge, colour, carried, thin };
}

// Mixes two poses that share one bent shape. The outline morphs from one to the
// other (their edge distances are blended), so a fin seen at a new angle changes
// shape instead of fading half-transparent; the colours are blended inside it.
function morph(a: ImageData, b: ImageData, t: number, thin: Thin) {
  const { width: w, height: h } = a;
  const sa = shapeOf(a);
  const sb = shapeOf(b);
  const out = new ImageData(w, h);
  const o = out.data;
  for (let p = 0; p < w * h; p++) {
    const edge = sa.edge[p] * (1 - t) + sb.edge[p] * t;
    const cover = Math.min(1, Math.max(0, 0.5 - edge));
    const aa = a.data[p * 4 + 3] / 255;
    const ab = b.data[p * 4 + 3] / 255;
    // Thin details (fin rays, antennae, filaments) are too fine to morph as outline:
    // they are faded across instead, so they are never lost. Solid parts only morph,
    // so they never turn half see-through.
    // "switch" hands over at once, halfway.
    const ta = thin === "switch" ? (t < 0.5 ? 0 : 1) : t;
    const faded = thin === "none" ? 0 : aa * sa.thin[p] * (1 - ta) + ab * sb.thin[p] * ta;
    if (cover <= 0 && faded <= 0) continue;
    // Lean on the pose that really covers this pixel over one whose colour was
    // only carried out from its edge.
    const wa = (1 - t) * (0.15 + aa);
    const wb = t * (0.15 + ab);
    const k = wb / (wa + wb);
    const alpha =
      thin === "none"
        ? cover
        : Math.max(faded, cover * (sa.carried[p] * (1 - k) + sb.carried[p] * k));
    for (let c = 0; c < 3; c++) {
      o[p * 4 + c] = sa.colour[p * 3 + c] * (1 - k) + sb.colour[p * 3 + c] * k;
    }
    o[p * 4 + 3] = alpha * 255;
  }
  return out;
}

// Replays a looping run of poses as `count` frames with bent in-betweens. With
// `even`, each step between poses gets time in proportion to how far the centre line
// moves in it, relative to the steps around it, so jumps left by dropped poses are
// spread out while the natural slowing at the ends of a stroke stays. Returns null
// when a pose has no clear long body to follow (then cross-fade instead).
export function bentInbetweens(
  poses: HTMLCanvasElement[],
  count: number,
  even: boolean,
  headRight: boolean,
  options: BendOptions = { reachAll: true, thin: "fade" },
) {
  const lines = traceSpines(poses, headRight);
  if (!lines) return null;
  const n = poses.length;
  const moved = lines.map((s, i) => {
    const next = lines[(i + 1) % n];
    let sum = 0;
    for (let k = 0; k < SAMPLES; k++) {
      sum += Math.hypot(next.points[k][0] - s.points[k][0], next.points[k][1] - s.points[k][1]);
    }
    return sum / SAMPLES + 0.3;
  });
  let time = poses.map(() => 1);
  if (even && n > 2) {
    const R = Math.min(2, Math.floor((n - 1) / 2));
    time = moved.map((d, i) => {
      let near = 0;
      for (let k = -R; k <= R; k++) near += moved[(i + k + n) % n];
      return d / (near / (2 * R + 1));
    });
  }
  const total = time.reduce((s, t) => s + t, 0);
  const starts = [0];
  for (const t of time) starts.push((starts.at(-1) ?? 0) + (t * count) / total);
  const need = options.reachAll ? sideReach(poses, lines) : null;
  let k = 0;
  const frames = Array.from({ length: count }, (_, j) => {
    while (k < n - 1 && starts[k + 1] <= j) k++;
    const t = (j - starts[k]) / (starts[k + 1] - starts[k]);
    const next = (k + 1) % n;
    const mid = curveSpine(
      lines[(k - 1 + n) % n],
      lines[k],
      lines[next],
      lines[(k + 2) % n],
      [time[(k - 1 + n) % n], time[k], time[next]],
      t,
    );
    return between(poses[k], poses[next], lines[k], lines[next], mid, t, need, options);
  });
  return { frames, starts, spines: lines };
}

// For bodies too short or round to bend (jellies, octopuses): each in-between morphs
// the outline from one pose to the next, so nothing turns half see-through, with
// the timing of each step from `starts` (as paceStarts gives it).
export function morphInbetweens(
  poses: HTMLCanvasElement[],
  starts: number[],
  count: number,
  thin: Thin = "fade",
) {
  const n = poses.length;
  const { width: w, height: h } = poses[0];
  const pixels = poses.map((p) => get2d(p, { willReadFrequently: true }).getImageData(0, 0, w, h));
  let k = 0;
  return Array.from({ length: count }, (_, j) => {
    while (k < n - 1 && starts[k + 1] <= j) k++;
    const t = (j - starts[k]) / (starts[k + 1] - starts[k]);
    const out = blank(w, h);
    const g = get2d(out);
    if (t < 0.002) g.drawImage(poses[k], 0, 0);
    else g.putImageData(morph(pixels[k], pixels[(k + 1) % n], t, thin), 0, 0);
    return out;
  });
}
