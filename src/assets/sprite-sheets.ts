import type { Point } from "../game/types.ts";
import { get2d } from "../platform/canvas.ts";

export interface AnglerFrame {
  image: HTMLCanvasElement;
  lamp: Point;
}

function floodMask(
  width: number,
  height: number,
  seed: (add: (pixel: number) => void) => void,
  include: (pixel: number) => boolean,
) {
  const size = width * height;
  const mask = new Uint8Array(size);
  const stack = new Int32Array(size);
  let n = 0;
  const add = (p: number) => {
    if (!mask[p] && include(p)) {
      mask[p] = 1;
      stack[n++] = p;
    }
  };
  seed(add);
  while (n) {
    const p = stack[--n];
    const x = p % width;
    if (x > 0) add(p - 1);
    if (x + 1 < width) add(p + 1);
    if (p >= width) add(p - width);
    if (p + width < size) add(p + width);
  }
  return mask;
}

export function keySpriteBackground(px: ImageData, hardT: number) {
  const IW = px.width,
    IH = px.height;
  const d = px.data;
  const N = IW * IH;
  const corners = [0, IW - 1, (IH - 1) * IW, N - 1];
  // Sheets with a transparent background are already cut out.
  if (corners.every((p) => d[p * 4 + 3] < 16)) {
    const alpha = new Uint8Array(N);
    for (let p = 0; p < N; p++) {
      if (d[p * 4 + 3] < 10) d[p * 4 + 3] = 0;
      alpha[p] = d[p * 4 + 3];
    }
    return { alpha, background: [0, 0, 0] };
  }
  // Background colour = average of the four corners.
  let br = 0,
    bg = 0,
    bb = 0;
  for (const p of corners) {
    br += d[p * 4];
    bg += d[p * 4 + 1];
    bb += d[p * 4 + 2];
  }
  br /= 4;
  bg /= 4;
  bb /= 4;
  if (bg > br + 80 && bg > bb + 80) return keyGreenScreen(px, [br, bg, bb]);
  const dist = (p: number) =>
    Math.max(Math.abs(d[p * 4] - br), Math.abs(d[p * 4 + 1] - bg), Math.abs(d[p * 4 + 2] - bb));
  // Flood ONLY through true background (tight threshold) from the sheet border, so
  // nothing inside an outlined body (white bellies, translucent jelly) is ever cleared.
  const bgMask = floodMask(
    IW,
    IH,
    (add) => {
      for (let x = 0; x < IW; x++) {
        add(x);
        add((IH - 1) * IW + x);
      }
      for (let y = 0; y < IH; y++) {
        add(y * IW);
        add(y * IW + IW - 1);
      }
    },
    (p) => dist(p) < hardT,
  );
  // Alpha: background = 0, sprite = fully opaque, 1px anti-aliased fringe on the edge.
  const alpha = new Uint8Array(N);
  for (let p = 0; p < N; p++) {
    if (bgMask[p]) continue;
    const x = p % IW;
    const edge =
      (x > 0 && bgMask[p - 1]) ||
      (x + 1 < IW && bgMask[p + 1]) ||
      (p >= IW && bgMask[p - IW]) ||
      (p + IW < N && bgMask[p + IW]);
    alpha[p] = edge ? Math.max(90, Math.min(255, Math.round(dist(p) * 5))) : 255;
  }
  for (let p = 0; p < N; p++) d[p * 4 + 3] = alpha[p];
  return { alpha, background: [br, bg, bb] };
}

// None of the creatures are green, so on a green screen every pixel's opacity can
// come from how much greener it is than red and blue. Edges, see-through fins and
// gaps between legs then key out as well as open background. Each kept pixel is
// assumed to mix the creature with the screen, so the screen is subtracted back out.
function keyGreenScreen(px: ImageData, background: number[]) {
  const { data: d, width, height } = px;
  const [br, bg, bb] = background;
  const screen = bg - Math.max(br, bb);
  // Up to this much extra green still counts as fully solid (highlights, noise).
  const solid = 12;
  const alpha = new Uint8Array(width * height);
  for (let p = 0; p < alpha.length; p++) {
    const i = p * 4;
    const green = d[i + 1] - Math.max(d[i], d[i + 2]);
    const a = Math.min(1, Math.max(0, 1 - (green - solid) / (screen * 0.92 - solid)));
    if (a < 0.04) {
      d[i + 3] = 0;
      continue;
    }
    const unmix = (value: number, key: number) =>
      Math.min(255, Math.max(0, (value - (1 - a) * key) / a));
    const r = unmix(d[i], br);
    const b = unmix(d[i + 2], bb);
    // Any green left over is spill from the screen.
    d[i] = r;
    d[i + 1] = Math.min(unmix(d[i + 1], bg), Math.max(r, b));
    d[i + 2] = b;
    d[i + 3] = alpha[p] = Math.round(a * 255);
  }
  return { alpha, background };
}

// Animal sheets are prepared ahead of time: cut out, aligned and in-betweened, in
// equal cells read left to right, top to bottom. The last row may be partly empty.
export function sliceAnimalGrid(
  img: HTMLImageElement,
  def: { cols: number; rows: number; frames: number },
) {
  const w = img.naturalWidth / def.cols;
  const h = img.naturalHeight / def.rows;
  return Array.from({ length: def.frames }, (_, i) => {
    const f = document.createElement("canvas");
    f.width = w;
    f.height = h;
    get2d(f).drawImage(img, (i % def.cols) * w, Math.floor(i / def.cols) * h, w, h, 0, 0, w, h);
    return f;
  });
}

// Edge strength of each frame seen over mid-grey water: outlines, eye and colour
// patches, which pin a body down where a plain dark area could match anywhere.
function edgeMap(frame: HTMLCanvasElement) {
  const { width: w, height: h } = frame;
  const d = get2d(frame, { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const v = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const a = d[p * 4 + 3] / 255;
    v[p] = ((d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2]) / 3) * a + 128 * (1 - a);
  }
  const e = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      e[p] = Math.abs(v[p + 1] - v[p - 1]) + Math.abs(v[p + w] - v[p - w]);
    }
  }
  return e;
}

// Half-size copy of an edge map, each pixel the average of a 2 x 2 block, so a
// coarse search still sees every thin edge.
function halve(e: Float32Array, w: number, h: number) {
  const hw = w >> 1;
  const hh = h >> 1;
  const out = new Float32Array(hw * hh);
  for (let y = 0; y < hh; y++) {
    for (let x = 0; x < hw; x++) {
      const p = 2 * y * w + 2 * x;
      out[y * hw + x] = (e[p] + e[p + 1] + e[p + w] + e[p + w + 1]) / 4;
    }
  }
  return out;
}

// Sum of edge differences between region [x0, x1] x [y0, y1] of `a` and `b` moved by (dx, dy).
function edgeMiss(
  a: Float32Array,
  b: Float32Array,
  w: number,
  h: number,
  [x0, x1, y0, y1]: number[],
  dx: number,
  dy: number,
) {
  let sum = 0;
  for (let y = y0; y <= y1; y++) {
    const yy = y + dy;
    for (let x = x0; x <= x1; x++) {
      const xx = x + dx;
      sum += Math.abs(a[y * w + x] - (xx >= 0 && xx < w && yy >= 0 && yy < h ? b[yy * w + xx] : 0));
    }
  }
  return sum;
}

// How far a region of frame 0 has moved in another frame, to a fraction of a pixel:
// a search over +-12 px at half size, then +-2 px at full size around its best.
function regionShift(
  full: [Float32Array, Float32Array],
  half: [Float32Array, Float32Array],
  w: number,
  h: number,
  box: number[],
) {
  const hb = box.map((v) => v >> 1);
  let [bx, by] = [0, 0];
  let best = Infinity;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      const m = edgeMiss(half[0], half[1], w >> 1, h >> 1, hb, dx, dy);
      if (m < best) {
        best = m;
        [bx, by] = [dx, dy];
      }
    }
  }
  const miss = (dx: number, dy: number) => edgeMiss(full[0], full[1], w, h, box, dx, dy);
  const [cx, cy] = [bx * 2, by * 2];
  best = Infinity;
  for (let dy = cy - 2; dy <= cy + 2; dy++) {
    for (let dx = cx - 2; dx <= cx + 2; dx++) {
      const m = miss(dx, dy);
      if (m < best) {
        best = m;
        [bx, by] = [dx, dy];
      }
    }
  }
  // Fit a parabola through the best shift and its neighbours along each axis.
  const fraction = (before: number, after: number) => {
    const curve = before - 2 * best + after;
    return curve > 0 ? Math.max(-0.5, Math.min(0.5, (before - after) / (2 * curve))) : 0;
  };
  return [
    bx + fraction(miss(bx - 1, by), miss(bx + 1, by)),
    by + fraction(miss(bx, by - 1), miss(bx, by + 1)),
  ];
}

// Holds two steady parts of the body, such as the head and the back, exactly where
// they are in frame 0. Each part is [left, right, top, bottom] as fractions of the
// frame. Every column of pixels is shifted: by the first part's correction up to its
// centre, by the second's from its centre on, and blended in between, so a body that
// arches between poses is straightened while the tail behind keeps its beat.
// Frames grow by `pad` px on each side so nothing is cut off.
export function steadyFrames(frames: HTMLCanvasElement[], parts: number[][]) {
  const { width: w, height: h } = frames[0];
  const boxes = parts.map(([l, r, t, b]) => [
    Math.round(l * w),
    Math.round(r * w),
    Math.round(t * h),
    Math.round(b * h),
  ]);
  const edges = frames.map(edgeMap);
  const halves = edges.map((e) => halve(e, w, h));
  // Where each part is in every frame, measured against frame 0.
  const tracked = edges.map((e, i) =>
    boxes.map((box) => regionShift([edges[0], e], [halves[0], halves[i]], w, h, box)),
  );
  // A median over neighbouring frames drops a single mismatched frame.
  const n = tracked.length;
  const moves = tracked.map((_, i) =>
    boxes.map((_, k) =>
      [0, 1].map((axis) => {
        const near = [-2, -1, 0, 1, 2].map((o) => tracked[(i + o + n) % n][k][axis]);
        return near.sort((p, q) => p - q)[2];
      }),
    ),
  );
  const [ca, cb] = boxes.map(([x0, x1]) => (x0 + x1) / 2);
  const blend = (x: number) => Math.min(1, Math.max(0, (x - ca) / (cb - ca)));
  const pad = Math.ceil(Math.max(...moves.flat(2).map(Math.abs))) + 1;
  const W = w + pad * 2;
  const H = h + pad * 2;
  const steadied = frames.map((frame, i) => {
    const src = get2d(frame, { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const g = get2d(out);
    const image = g.createImageData(W, H);
    const dst = image.data;
    const [[sax, say], [sbx, sby]] = moves[i];
    for (let X = 0; X < W; X++) {
      // Each output column samples frame i where this column's content has moved to.
      const t = blend(X - pad);
      const sx = X - pad + sax + (sbx - sax) * t;
      const sy0 = say + (sby - say) * t - pad;
      const x0 = Math.floor(sx);
      const fx = sx - x0;
      const y0base = Math.floor(sy0);
      const fy = sy0 - y0base;
      const left = x0 >= 0 && x0 < w;
      const right = x0 + 1 >= 0 && x0 + 1 < w;
      if (!left && !right) continue;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;
      for (let Y = 0; Y < H; Y++) {
        const y0 = Y + y0base;
        const top = y0 >= 0 && y0 < h;
        const bottom = y0 + 1 >= 0 && y0 + 1 < h;
        if (!top && !bottom) continue;
        // Bilinear sample in premultiplied colour, so transparent edges don't darken.
        let r = 0;
        let gg = 0;
        let bb = 0;
        let al = 0;
        const take = (xx: number, yy: number, wt: number) => {
          const q = (yy * w + xx) * 4;
          const k = src[q + 3] * wt;
          r += src[q] * k;
          gg += src[q + 1] * k;
          bb += src[q + 2] * k;
          al += k;
        };
        if (top && left) take(x0, y0, w00);
        if (top && right) take(x0 + 1, y0, w10);
        if (bottom && left) take(x0, y0 + 1, w01);
        if (bottom && right) take(x0 + 1, y0 + 1, w11);
        if (al > 0) {
          const o = (Y * W + X) * 4;
          dst[o] = r / al;
          dst[o + 1] = gg / al;
          dst[o + 2] = bb / al;
          dst[o + 3] = al;
        }
      }
    }
    g.putImageData(image, 0, 0);
    return out;
  });
  return { frames: steadied, pad };
}

// Small grey-backed copy of a frame for comparing poses: outlines and colour patches
// both count.
function poseSample(frame: HTMLCanvasElement) {
  const w = 96;
  const h = Math.max(1, Math.round((w * frame.height) / frame.width));
  const small = document.createElement("canvas");
  small.width = w;
  small.height = h;
  const g = get2d(small, { willReadFrequently: true });
  g.drawImage(frame, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const v = new Float32Array(w * h);
  for (let p = 0; p < v.length; p++) {
    const a = d[p * 4 + 3] / 255;
    v[p] = (a * (d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2])) / 3 + (1 - a) * 128;
  }
  return v;
}

// Replays a looping run of frames as `count` frames. With `even`, each step between
// frames gets time in proportion to how much the pose changes in it, relative to the
// steps around it: jumps left by dropped frames are spread out, while the natural
// slowing at the ends of a stroke stays. Otherwise every frame gets the same time.
// In-between positions are cross-fades of the two neighbouring frames.
export function evenPace(frames: HTMLCanvasElement[], count: number, even: boolean) {
  const n = frames.length;
  const starts = paceStarts(frames, count, even);
  const { width: w, height: h } = frames[0];
  let k = 0;
  return Array.from({ length: count }, (_, j) => {
    while (k < n - 1 && starts[k + 1] <= j) k++;
    const mix = (j - starts[k]) / (starts[k + 1] - starts[k]);
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const g = get2d(out);
    // Adding the weighted poses keeps the shared body opaque.
    g.globalAlpha = 1 - mix;
    g.drawImage(frames[k], 0, 0);
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = mix;
    g.drawImage(frames[(k + 1) % n], 0, 0);
    return out;
  });
}

// Where each of `frames` starts when the loop is replayed as `count` frames (see
// evenPace); the last entry is `count`.
export function paceStarts(frames: HTMLCanvasElement[], count: number, even: boolean) {
  const n = frames.length;
  let time = frames.map(() => 1);
  if (even && n > 2) {
    const samples = frames.map(poseSample);
    const step = samples.map((a, i) => {
      const b = samples[(i + 1) % n];
      let sum = 0;
      for (let p = 0; p < a.length; p++) sum += Math.abs(a[p] - b[p]);
      return sum / a.length + 0.05;
    });
    const R = Math.min(4, Math.floor((n - 1) / 2));
    time = step.map((d, i) => {
      let near = 0;
      for (let k = -R; k <= R; k++) near += step[(i + k + n) % n];
      return d / (near / (2 * R + 1));
    });
  }
  const total = time.reduce((s, t) => s + t, 0);
  const starts = [0];
  for (const t of time) starts.push((starts.at(-1) ?? 0) + (t * count) / total);
  return starts;
}

// Each entry measures [bodyX, bodyY, lureX, lureY] in the original sheet.
// The gaps vary by row. Equal-width cells cut into the fins.
const ANGLER_ROWS = [
  {
    top: 50,
    bottom: 314,
    cuts: [0, 202, 396, 613, 831, 1055, 1263, 1536],
    poses: [
      [110, 210, 111, 134],
      [276, 200, 334, 130],
      [481, 199, 554, 129],
      [712, 198, 796, 129],
      [935, 196, 1015, 132],
      [1154, 197, 1241, 131],
      [1379, 197, 1470, 129],
    ],
  },
  {
    top: 314,
    bottom: 572,
    cuts: [0, 236, 446, 645, 844, 1060, 1297, 1536],
    poses: [
      [128, 461, 65, 384],
      [333, 460, 269, 380],
      [539, 460, 477, 381],
      [742, 462, 705, 379],
      [947, 462, 928, 385],
      [1180, 460, 1126, 383],
      [1408, 460, 1346, 386],
    ],
  },
  {
    top: 572,
    bottom: 830,
    cuts: [0, 216, 414, 621, 849, 1108, 1316, 1536],
    poses: [
      [118, 725, 187, 652],
      [316, 727, 383, 654],
      [522, 725, 586, 649],
      [735, 723, 795, 653],
      [989, 728, 950, 655],
      [1223, 728, 1154, 651],
      [1392, 723, 1455, 648],
    ],
  },
  {
    // Mirrored in the sheet itself, cell by cell, to finish the turn the other way.
    top: 830,
    bottom: 1100,
    cuts: [0, 185, 389, 609, 826, 1061, 1284, 1536],
    poses: [
      [96, 972, 38, 897],
      [286, 973, 217, 899],
      [495, 973, 414, 899],
      [720, 977, 650, 900],
      [957, 979, 888, 898],
      [1188, 979, 1134, 900],
      [1414, 982, 1413, 902],
    ],
  },
];

// Where each anglerfish pose is cut from the sheet, in sheet pixels.
export const ANGLER_CELLS = ANGLER_ROWS.flatMap(({ top, bottom, cuts, poses }) =>
  poses.map((_, column) => ({
    x: cuts[column],
    y: top,
    w: cuts[column + 1] - cuts[column],
    h: bottom - top,
  })),
);

function keepSpriteSilhouette(pixels: ImageData, x: number, y: number) {
  const { data, width, height } = pixels;
  const silhouette = floodMask(
    width,
    height,
    (add) => add(y * width + x),
    (p) => data[p * 4 + 3] > 0,
  );
  for (let p = 0; p < silhouette.length; p++) {
    if (!silhouette[p]) data[p * 4 + 3] = 0;
  }
}

// The pixels at the edge of the fish still carry the light grey of the sheet, which
// shows as a pale rim on dark water. Within 2 px of the cut, opacity follows how much
// a pixel differs from the grey, and the grey is taken back out of its colour.
function unmixRim(pixels: ImageData, background: number[]) {
  const { data, width, height } = pixels;
  const [br, bg, bb] = background;
  const near = new Uint8Array(width * height);
  for (let p = 0; p < near.length; p++) {
    if (data[p * 4 + 3]) continue;
    const [x, y] = [p % width, Math.floor(p / width)];
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx >= 0 && ny >= 0 && nx < width && ny < height) near[ny * width + nx] = 1;
      }
    }
  }
  for (let p = 0; p < near.length; p++) {
    const i = p * 4;
    if (!near[p] || !data[i + 3]) continue;
    const differs = Math.max(
      Math.abs(data[i] - br),
      Math.abs(data[i + 1] - bg),
      Math.abs(data[i + 2] - bb),
    );
    const a = Math.min(1, Math.max(0.05, differs / 90));
    if (a >= 1) continue;
    data[i] = Math.min(255, Math.max(0, (data[i] - (1 - a) * br) / a));
    data[i + 1] = Math.min(255, Math.max(0, (data[i + 1] - (1 - a) * bg) / a));
    data[i + 2] = Math.min(255, Math.max(0, (data[i + 2] - (1 - a) * bb) / a));
    data[i + 3] = Math.min(data[i + 3], Math.round(a * 255));
  }
}

function softenLure(pixels: ImageData, x: number, y: number, background: number[]) {
  const { data, width, height } = pixels;
  const [backRed, backGreen] = background;
  const radius = 35;
  for (let dy = -radius; dy <= radius; dy++) {
    const row = y + dy;
    if (row < 0 || row >= height) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const col = x + dx;
      const distanceSquared = dx * dx + dy * dy;
      if (col < 0 || col >= width || distanceSquared >= radius * radius) continue;
      const offset = (row * width + col) * 4;
      const r = data[offset];
      const g = data[offset + 1];
      const b = data[offset + 2];
      // Halo pixels keep the matte's green level. The white bulb and orange stem don't.
      if (!data[offset + 3] || r <= backRed || Math.abs(g - backGreen) > 21 || b < 140) continue;
      const intensity = (r - backRed) / (255 - backRed);
      data[offset] = 255;
      data[offset + 1] = 186;
      data[offset + 2] = 96;
      data[offset + 3] *= 0.55 * intensity ** 2 * (1 - distanceSquared / radius ** 2);
    }
  }
}

export function sliceAnglerSheet(sheet: HTMLImageElement): AnglerFrame[] {
  const source = document.createElement("canvas");
  source.width = sheet.naturalWidth;
  source.height = sheet.naturalHeight;
  const ctx = get2d(source, { willReadFrequently: true });
  ctx.drawImage(sheet, 0, 0);

  const size = 272;
  const center = size / 2;
  return ANGLER_ROWS.flatMap(({ top, bottom, cuts, poses }) =>
    poses.map(([bodyX, bodyY, lureX, lureY], column) => {
      const left = cuts[column];
      const pixels = ctx.getImageData(left, top, cuts[column + 1] - left, bottom - top);
      const { background } = keySpriteBackground(pixels, 19);
      keepSpriteSilhouette(pixels, bodyX - left, bodyY - top);
      unmixRim(pixels, background);
      softenLure(pixels, lureX - left, lureY - top, background);

      const image = document.createElement("canvas");
      image.width = size;
      image.height = size;
      get2d(image).putImageData(pixels, center + left - bodyX, center + top - bodyY);
      return {
        image,
        lamp: { x: (lureX - bodyX) / size, y: (lureY - bodyY) / size },
      };
    }),
  );
}
