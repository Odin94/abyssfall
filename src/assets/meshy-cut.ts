// Cuts the poses out of a Meshy sheet (4 x 4 poses on a plain background) by their
// shape rather than by the grid: a pose whose antennae, fin rays or tail reach past
// its grid cell keeps them, and nothing of a neighbouring pose comes along. Each
// pose is then placed so one part of the animal stays put from pose to pose:
//   head: the front quarter of the body (whales, fish)
//   body: the thick middle of the body (the turtle's shell, while the flippers move)
//   eye:  the eye (the octopus, whose whole body moves around it)
import { get2d } from "../platform/canvas.ts";
import { keySpriteBackground } from "./sprite-sheets.ts";

export type Anchor = "head" | "body" | "eye";

// Pixels at least this opaque count as part of an animal.
const SEEN = 20;
// Parts closer than this to each other (antenna pieces, fin rays) belong together.
const JOIN = 3;

// A creature on black: opacity follows brightness, so thin antennae and leg tips get
// soft, faint edges instead of being cut hard or dropped, and the colour is divided
// back out of the black. Small round dark spots enclosed by the body (the eye)
// stay solid.
function keyDark(px: ImageData) {
  const { data: d, width: w, height: h } = px;
  const n = w * h;
  const LOW = 24;
  const HIGH = 120;
  const bright = new Uint8Array(n);
  for (let p = 0; p < n; p++) bright[p] = Math.max(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]);
  // Dark pixels reached from the border are water; small dark pockets that are not
  // are part of the animal.
  const water = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const visit = (p: number) => {
    if (!water[p] && bright[p] <= 40) {
      water[p] = 1;
      queue[tail++] = p;
    }
  };
  for (let x = 0; x < w; x++) {
    visit(x);
    visit((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    visit(y * w);
    visit(y * w + w - 1);
  }
  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    if (x > 0) visit(p - 1);
    if (x < w - 1) visit(p + 1);
    if (p >= w) visit(p - w);
    if (p < n - w) visit(p + w);
  }
  const pocket = new Uint8Array(n);
  const seen = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (seen[p] || water[p] || bright[p] > 40) continue;
    const members: number[] = [];
    head = 0;
    tail = 0;
    seen[p] = 1;
    queue[tail++] = p;
    while (head < tail) {
      const q = queue[head++];
      members.push(q);
      const x = q % w;
      for (const r of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) {
        if (r >= 0 && r < n && !seen[r] && !water[r] && bright[r] <= 40) {
          seen[r] = 1;
          queue[tail++] = r;
        }
      }
    }
    // Only a small round spot is an eye; long gaps (between legs) are water.
    let x0 = w;
    let y0 = h;
    let x1 = 0;
    let y1 = 0;
    for (const q of members) {
      x0 = Math.min(x0, q % w);
      x1 = Math.max(x1, q % w);
      y0 = Math.min(y0, Math.floor(q / w));
      y1 = Math.max(y1, Math.floor(q / w));
    }
    const [bw, bh] = [x1 - x0 + 1, y1 - y0 + 1];
    const round = Math.max(bw, bh) <= 1.6 * Math.min(bw, bh) && members.length >= 0.55 * bw * bh;
    if (members.length >= 12 && members.length < 300 && round) {
      for (const q of members) pocket[q] = 1;
    }
  }
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    if (pocket[p]) {
      d[i + 3] = 255;
      continue;
    }
    const a = Math.min(1, Math.max(0, (bright[p] - LOW) / (HIGH - LOW)));
    if (a <= 0) {
      d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
      continue;
    }
    for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, d[i + c] / a);
    d[i + 3] = Math.round(a * 255);
  }
}

// Keys out the background. On black, see-through animals take their opacity from
// their brightness, unless `solid`: then only the black around the animal goes.
function keySheet(px: ImageData, solid: boolean) {
  const { data: d, width: w, height: h } = px;
  const corners = [0, w - 1, (h - 1) * w, w * h - 1];
  const black = corners.every(
    (p) => d[p * 4 + 3] > 200 && Math.max(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) < 20,
  );
  if (black && !solid) keyDark(px);
  else keySpriteBackground(px, 19);
}

// Grows a mask by `r` pixels in every direction (a square), in two passes.
function grow(mask: Uint8Array, w: number, h: number, r: number) {
  const across = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let last = -1e9;
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) last = x;
      if (x - last <= r) across[y * w + x] = 1;
    }
    last = 1e9;
    for (let x = w - 1; x >= 0; x--) {
      if (mask[y * w + x]) last = x;
      if (last - x <= r) across[y * w + x] = 1;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let last = -1e9;
    for (let y = 0; y < h; y++) {
      if (across[y * w + x]) last = y;
      if (y - last <= r) out[y * w + x] = 1;
    }
    last = 1e9;
    for (let y = h - 1; y >= 0; y--) {
      if (across[y * w + x]) last = y;
      if (last - y <= r) out[y * w + x] = 1;
    }
  }
  return out;
}

interface Part {
  area: number;
  sx: number;
  sy: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

// Groups of pixels lying close together: an id per pixel (-1 for none) and each
// group's size, middle and bounds, counting only pixels that are really seen.
function parts(alpha: Uint8Array, w: number, h: number) {
  const n = w * h;
  const mask = new Uint8Array(n);
  for (let p = 0; p < n; p++) mask[p] = alpha[p] >= SEEN ? 1 : 0;
  const near = grow(mask, w, h, JOIN);
  const id = new Int32Array(n).fill(-1);
  const list: Part[] = [];
  const queue = new Int32Array(n);
  for (let p = 0; p < n; p++) {
    if (!near[p] || id[p] >= 0) continue;
    const part: Part = { area: 0, sx: 0, sy: 0, x0: w, y0: h, x1: -1, y1: -1 };
    const k = list.length;
    list.push(part);
    let head = 0;
    let tail = 0;
    id[p] = k;
    queue[tail++] = p;
    while (head < tail) {
      const q = queue[head++];
      const x = q % w;
      const y = (q - x) / w;
      if (mask[q]) {
        part.area++;
        part.sx += x;
        part.sy += y;
        part.x0 = Math.min(part.x0, x);
        part.y0 = Math.min(part.y0, y);
        part.x1 = Math.max(part.x1, x);
        part.y1 = Math.max(part.y1, y);
      }
      for (const r of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) {
        if (r >= 0 && r < n && near[r] && id[r] < 0) {
          id[r] = k;
          queue[tail++] = r;
        }
      }
    }
  }
  return { id, list };
}

// Distance from a point to a box (0 inside).
function boxDistance(x: number, y: number, b: Part) {
  const dx = Math.max(b.x0 - x, 0, x - b.x1);
  const dy = Math.max(b.y0 - y, 0, y - b.y1);
  return Math.hypot(dx, dy);
}

// For each pixel of `solid`, roughly how far it is from the edge (3-4 chamfer).
function depth(solid: Uint8Array, w: number, h: number) {
  const d = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) d[p] = solid[p] ? 1e9 : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (!d[p]) continue;
      d[p] = Math.min(
        d[p],
        at(x - 1, y) + 3,
        at(x, y - 1) + 3,
        at(x - 1, y - 1) + 4,
        at(x + 1, y - 1) + 4,
      );
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const p = y * w + x;
      if (!d[p]) continue;
      d[p] = Math.min(
        d[p],
        at(x + 1, y) + 3,
        at(x, y + 1) + 3,
        at(x + 1, y + 1) + 4,
        at(x - 1, y + 1) + 4,
      );
    }
  }
  return d;
}

// The point of a pose that should stay put, in the pose's own pixels (`own` marks
// them within its bounds box `b`, of width bw and height bh).
function anchorOf(
  data: Uint8ClampedArray,
  own: Uint8Array,
  bw: number,
  bh: number,
  anchor: Anchor,
  headRight: boolean,
): [number, number] {
  const a = (p: number) => (own[p] ? data[p * 4 + 3] : 0);
  const centre = (weight: (p: number) => number): [number, number] | null => {
    let s = 0;
    let sx = 0;
    let sy = 0;
    for (let p = 0; p < bw * bh; p++) {
      const v = weight(p);
      if (!v) continue;
      s += v;
      sx += v * (p % bw);
      sy += v * Math.floor(p / bw);
    }
    return s ? [sx / s, sy / s] : null;
  };
  const solid = new Uint8Array(bw * bh);
  for (let p = 0; p < bw * bh; p++) solid[p] = a(p) > 128 ? 1 : 0;
  if (anchor === "body") {
    const deep = depth(solid, bw, bh);
    let most = 0;
    for (const v of deep) most = Math.max(most, v);
    const found = centre((p) => (deep[p] >= most * 0.6 ? deep[p] : 0));
    if (found) return found;
  }
  if (anchor === "eye") {
    // The largest dark spot well inside the body.
    const deep = depth(solid, bw, bh);
    const lum = (p: number) => 0.3 * data[p * 4] + 0.59 * data[p * 4 + 1] + 0.11 * data[p * 4 + 2];
    const dark = new Uint8Array(bw * bh);
    for (let p = 0; p < bw * bh; p++) dark[p] = a(p) > 200 && deep[p] >= 6 && lum(p) < 70 ? 1 : 0;
    const spots = parts(
      dark.map((v) => v * 255),
      bw,
      bh,
    );
    const best = spots.list.reduce<Part | null>((m, s) => (!m || s.area > m.area ? s : m), null);
    if (best && best.area >= 8) return [best.sx / best.area, best.sy / best.area];
  }
  // The head: the middle of the front quarter of the solid body.
  let left = bw;
  let right = -1;
  for (let p = 0; p < bw * bh; p++) {
    if (solid[p]) {
      left = Math.min(left, p % bw);
      right = Math.max(right, p % bw);
    }
  }
  const quarter = (right - left) / 4;
  const [x0, x1] = headRight ? [right - quarter, right] : [left, left + quarter];
  return (
    centre((p) => {
      const x = p % bw;
      return x >= x0 && x <= x1 ? a(p) : 0;
    }) ?? [bw / 2, bh / 2]
  );
}

// The poses of a sheet of grid x grid poses, background removed, all on canvases of
// one size, each placed so its anchor lands on the same spot.
export function cutPoses(
  image: HTMLImageElement,
  grid: number | [number, number],
  anchor: Anchor,
  headRight: boolean,
  solid = false,
) {
  const W = image.naturalWidth;
  const H = image.naturalHeight;
  const sheet = document.createElement("canvas");
  sheet.width = W;
  sheet.height = H;
  const g = get2d(sheet, { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const px = g.getImageData(0, 0, W, H);
  keySheet(px, solid);
  const d = px.data;
  const alpha = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p++) alpha[p] = d[p * 4 + 3];
  const { id, list } = parts(alpha, W, H);
  const [cols, rows] = typeof grid === "number" ? [grid, grid] : grid;
  const cw = W / cols;
  const ch = H / rows;
  // Each cell's animal: the largest group whose middle lies in the cell.
  const bodies: number[] = [];
  for (let c = 0; c < cols * rows; c++) {
    const [x0, y0] = [(c % cols) * cw, Math.floor(c / cols) * ch];
    let best = -1;
    list.forEach((part, k) => {
      if (!part.area) return;
      const [mx, my] = [part.sx / part.area, part.sy / part.area];
      if (mx < x0 || mx >= x0 + cw || my < y0 || my >= y0 + ch) return;
      if (best < 0 || part.area > list[best].area) best = k;
    });
    bodies.push(best);
  }
  // Every other group joins the nearest animal; specks far from any are dropped.
  const owner = list.map((part, k) => {
    const own = bodies.indexOf(k);
    if (own >= 0) return own;
    if (!part.area) return -1;
    const [mx, my] = [part.sx / part.area, part.sy / part.area];
    let best = -1;
    let bestD = Infinity;
    bodies.forEach((b, c) => {
      if (b < 0) return;
      const dist = boxDistance(mx, my, list[b]);
      if (dist < bestD) {
        bestD = dist;
        best = c;
      }
    });
    if (bestD > cw * 0.4 || (part.area < 40 && bestD > 15)) return -1;
    return best;
  });
  const placed = bodies.map((_, c) => {
    let x0 = W;
    let y0 = H;
    let x1 = -1;
    let y1 = -1;
    for (let p = 0; p < W * H; p++) {
      if (id[p] < 0 || owner[id[p]] !== c || !alpha[p]) continue;
      const x = p % W;
      const y = (p - x) / W;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    if (x1 < 0) return null;
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    const own = new Uint8Array(bw * bh);
    const pose = new ImageData(bw, bh);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const p = (y + y0) * W + x + x0;
        if (id[p] < 0 || owner[id[p]] !== c) continue;
        own[y * bw + x] = 1;
        for (let k = 0; k < 4; k++) pose.data[(y * bw + x) * 4 + k] = d[p * 4 + k];
      }
    }
    const [ax, ay] = anchorOf(pose.data, own, bw, bh, anchor, headRight);
    return { pose, ax, ay, bw, bh };
  });
  const kept = placed.filter((p) => p !== null);
  const MARGIN = 4;
  const left = Math.max(...kept.map((p) => p.ax)) + MARGIN;
  const top = Math.max(...kept.map((p) => p.ay)) + MARGIN;
  const right = Math.max(...kept.map((p) => p.bw - p.ax)) + MARGIN;
  const bottom = Math.max(...kept.map((p) => p.bh - p.ay)) + MARGIN;
  const size = [Math.ceil(left + right), Math.ceil(top + bottom)];
  return placed.map((one) => {
    const out = document.createElement("canvas");
    out.width = size[0];
    out.height = size[1];
    if (!one) return out;
    const { pose, ax, ay, bw, bh } = one;
    const piece = document.createElement("canvas");
    piece.width = bw;
    piece.height = bh;
    get2d(piece).putImageData(pose, 0, 0);
    get2d(out, { willReadFrequently: true }).drawImage(piece, left - ax, top - ay);
    return out;
  });
}
