import type { Point } from "../game/types.ts";
import { get2d } from "../platform/canvas.ts";

interface AnimalSheet {
  rows: number;
  cols: number;
  matteThreshold?: number;
  soft?: number;
  silhouetteAnchor?: number[];
}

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

function keySpriteBackground(px: ImageData, hardT: number) {
  const IW = px.width,
    IH = px.height;
  const d = px.data;
  const N = IW * IH;
  // Background colour = average of the four corners.
  let br = 0,
    bg = 0,
    bb = 0;
  for (const p of [0, IW - 1, (IH - 1) * IW, N - 1]) {
    br += d[p * 4];
    bg += d[p * 4 + 1];
    bb += d[p * 4 + 2];
  }
  br /= 4;
  bg /= 4;
  bb /= 4;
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

// Splits a 1D occupancy profile into `count` content bands (gaps = empty runs).
// Returns null if the sheet doesn't split cleanly.
function findBands(profile: Uint8Array, count: number, minGap: number) {
  const bands = [];
  let start = -1,
    gap = 0;
  for (let i = 0; i < profile.length; i++) {
    if (profile[i]) {
      if (start < 0) start = i;
      gap = 0;
    } else if (start >= 0) {
      gap++;
      if (gap >= minGap) {
        bands.push([start, i - gap]);
        start = -1;
        gap = 0;
      }
    }
  }
  if (start >= 0) bands.push([start, profile.length - 1 - gap]);
  // Drop tiny specks (noise)
  const real = bands.filter((b) => b[1] - b[0] > 6);
  return real.length === count ? real : null;
}

export function sliceAnimalSheet(img: HTMLImageElement, def: AnimalSheet) {
  const IW = img.naturalWidth,
    IH = img.naturalHeight;
  const sc = document.createElement("canvas");
  sc.width = IW;
  sc.height = IH;
  const sx = get2d(sc, { willReadFrequently: true });
  sx.drawImage(img, 0, 0);
  const px = sx.getImageData(0, 0, IW, IH);
  const { alpha } = keySpriteBackground(px, def.matteThreshold ?? (def.soft ? 22 : 26));
  sx.putImageData(px, 0, 0);

  // ---- locate every frame by its actual content, not by a naive uniform grid ----
  const rowProf = new Uint8Array(IH);
  for (let y = 0; y < IH; y++) {
    for (let x = 0; x < IW; x++)
      if (alpha[y * IW + x] > 128) {
        rowProf[y] = 1;
        break;
      }
  }
  const cw = IW / def.cols,
    chh = IH / def.rows;
  let rowBands = findBands(rowProf, def.rows, 4);
  if (!rowBands)
    rowBands = Array.from({ length: def.rows }, (_, r) => [
      Math.round(r * chh),
      Math.round((r + 1) * chh) - 1,
    ]);
  const rects: { x0: number; y0: number; x1: number; y1: number }[] = [];
  for (const [y0, y1] of rowBands) {
    const colProf = new Uint8Array(IW);
    for (let x = 0; x < IW; x++) {
      for (let y = y0; y <= y1; y++)
        if (alpha[y * IW + x] > 128) {
          colProf[x] = 1;
          break;
        }
    }
    let colBands = findBands(colProf, def.cols, 4);
    if (!colBands)
      colBands = Array.from({ length: def.cols }, (_, c) => [
        Math.round(c * cw),
        Math.round((c + 1) * cw) - 1,
      ]);
    for (const [x0, x1] of colBands) {
      // tighten to actual content in this cell
      let tx0 = x1,
        tx1 = x0,
        ty0 = y1,
        ty1 = y0;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (alpha[y * IW + x] > 128) {
            if (x < tx0) tx0 = x;
            if (x > tx1) tx1 = x;
            if (y < ty0) ty0 = y;
            if (y > ty1) ty1 = y;
          }
        }
      }
      if (tx1 < tx0) {
        tx0 = x0;
        tx1 = x1;
        ty0 = y0;
        ty1 = y1;
      }
      rects.push({ x0: tx0, y0: ty0, x1: tx1, y1: ty1 });
    }
  }

  // ---- register every frame against frame 0 so the body stays put (no bounce) ----
  const S = 4;
  const DW = Math.ceil(IW / S),
    DH = Math.ceil(IH / S);
  const dm = new Uint8Array(DW * DH);
  for (let y = 0; y < IH; y += S) {
    for (let x = 0; x < IW; x += S) if (alpha[y * IW + x] > 128) dm[(y / S) * DW + x / S] = 1;
  }
  const ctr = (r: (typeof rects)[number]) => [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
  const r0 = rects[0];
  const [c0x, c0y] = ctr(r0);
  const offs = rects.map((r, i) => {
    const [cx, cy] = ctr(r);
    const gx = Math.round((cx - c0x) / S),
      gy = Math.round((cy - c0y) / S);
    if (i === 0) return [0, 0];
    const R = 14;
    let best = -1,
      bx = gx,
      by = gy;
    const ax0 = Math.floor(r0.x0 / S),
      ax1 = Math.floor(r0.x1 / S),
      ay0 = Math.floor(r0.y0 / S),
      ay1 = Math.floor(r0.y1 / S);
    const lx0 = Math.floor(r.x0 / S),
      lx1 = Math.floor(r.x1 / S),
      ly0 = Math.floor(r.y0 / S),
      ly1 = Math.floor(r.y1 / S);
    for (let oy = gy - R; oy <= gy + R; oy++) {
      for (let ox = gx - R; ox <= gx + R; ox++) {
        // Only scan the intersection of the reference and shifted frame.
        const x0 = Math.max(ax0, lx0 - ox);
        const x1 = Math.min(ax1, lx1 - ox);
        const y0 = Math.max(ay0, ly0 - oy);
        const y1 = Math.min(ay1, ly1 - oy);
        let s = 0;
        for (let y = y0; y <= y1; y++) {
          const referenceRow = y * DW;
          const shiftedRow = (y + oy) * DW + ox;
          for (let x = x0; x <= x1; x++) {
            s += dm[referenceRow + x] & dm[shiftedRow + x];
          }
        }
        // prefer the smallest shift from the centre guess on ties
        if (
          s > best ||
          (s === best &&
            Math.abs(ox - gx) + Math.abs(oy - gy) < Math.abs(bx - gx) + Math.abs(by - gy))
        ) {
          best = s;
          bx = ox;
          by = oy;
        }
      }
    }
    return [bx * S, by * S];
  });
  // Common frame box in frame-0 space covering every (shifted) frame.
  let ux0 = Infinity,
    uy0 = Infinity,
    ux1 = -Infinity,
    uy1 = -Infinity;
  rects.forEach((r, i) => {
    ux0 = Math.min(ux0, r.x0 - offs[i][0]);
    uy0 = Math.min(uy0, r.y0 - offs[i][1]);
    ux1 = Math.max(ux1, r.x1 - offs[i][0]);
    uy1 = Math.max(uy1, r.y1 - offs[i][1]);
  });
  const fw = Math.ceil(ux1 - ux0 + 3),
    fh = Math.ceil(uy1 - uy0 + 3);
  return rects.map((r, i) => {
    const f = document.createElement("canvas");
    f.width = fw;
    f.height = fh;
    const fx = get2d(f);
    const dx = r.x0 - offs[i][0] - ux0 + 1,
      dy = r.y0 - offs[i][1] - uy0 + 1;
    const w = r.x1 - r.x0 + 1,
      h = r.y1 - r.y0 + 1;
    fx.drawImage(sc, r.x0, r.y0, w, h, dx, dy, w, h);
    if (def.silhouetteAnchor) {
      const [x, y] = def.silhouetteAnchor;
      const pixels = fx.getImageData(0, 0, fw, fh);
      keepSpriteSilhouette(pixels, Math.floor(x * fw), Math.floor(y * fh));
      fx.putImageData(pixels, 0, 0);
    }
    return f;
  });
}

// Each entry measures [bodyX, bodyY, lureX, lureY] in the original sheet.
// The gaps vary by row. Equal-width cells cut into the fins.
const ANGLER_ROWS = [
  {
    top: 50,
    bottom: 314,
    cuts: [0, 202, 396, 613, 831, 1045, 1263, 1536],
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
    top: 830,
    bottom: 1100,
    cuts: [0, 185, 389, 609, 826, 1061, 1284, 1536],
    poses: [
      [88, 972, 146, 897],
      [287, 973, 356, 899],
      [502, 973, 583, 899],
      [714, 977, 784, 900],
      [929, 979, 998, 898],
      [1156, 979, 1210, 900],
      [1405, 982, 1406, 902],
    ],
  },
];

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
