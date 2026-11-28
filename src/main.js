import "@fontsource/cinzel/latin-700.css";
import "@fontsource/lora/latin-400.css";
import "@fontsource/lora/latin-700.css";
import "./rosebud/game-defaults.css";
import "./rosebud/game-defaults.js";

// Abyssal Descent - a Mariana Trench roguelite
const W = 1920;
const H = 1080;
const PX = 3.6; // pixels per meter
const BOTTOM = 10935;
const WALL = 170;
const DISPLAY = "'Cinzel', serif";
const BODY = "'Lora', serif";

const container = document.getElementById("game-container");
const canvas = document.createElement("canvas");
container.appendChild(canvas);
const ctx = canvas.getContext("2d");
const dark = document.createElement("canvas");
dark.width = W / 2;
dark.height = H / 2;
const dctx = dark.getContext("2d");

let viewScale = 1;
let offX = 0;
let offY = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = container.clientWidth;
  const ch = container.clientHeight;
  canvas.width = cw * dpr;
  canvas.height = ch * dpr;
  canvas.style.width = cw + "px";
  canvas.style.height = ch + "px";
  const s = Math.min(cw / W, ch / H);
  viewScale = s * dpr;
  offX = ((cw - W * s) / 2) * dpr;
  offY = ((ch - H * s) / 2) * dpr;
}
window.addEventListener("resize", resize);
resize();

// ---------- assets ----------
const assetUrls = import.meta.glob("../assets/*.{jpeg,mp3,png,webp}", {
  eager: true,
  import: "default",
  query: "?url",
});

function assetUrl(path) {
  return assetUrls[`../assets/${path}`];
}

function loadImage(path) {
  const im = new Image();
  im.crossOrigin = "anonymous";
  im.src = assetUrl(path);
  return im;
}
const IMG = {
  diver: loadImage("diver.webp"),
  turtle: loadImage("gentle-turtle.webp"),
  squid: loadImage("shy-squid.webp"),
  fish: loadImage("glow-fish.webp"),
  jelly: loadImage("jelly.webp"),
  angler: loadImage("angler.webp"),
  anglerSwim: loadImage("7f2d0c5c-d805-41af-82ec-a23ef755276a.jpeg"),
  anglerOrbit: loadImage("whatsapp-image-2026-11-14-at-13-24-54.jpeg"),
  eel: loadImage("eel.webp"),
  rock: loadImage("rock.webp"),
  pearl: loadImage("pearl.webp"),
  beast: loadImage("abyss-beast.webp"),
  octopus: loadImage("giant-octopus.webp"),
  boat: loadImage("boat.webp"),
  diverIdle: loadImage("diver-idle.webp"),
  wall: loadImage("trench-wall.webp"),
};

let ANGLER_SWIM_FRAMES = [];
let ANGLER_ORBIT_FRAMES = [];
let ANGLER_LAMPS = [];

function makeKeyedFrame(image, sx, sy, sw, sh, outW, outH, isolate = false) {
  const frame = document.createElement("canvas");
  frame.width = outW;
  frame.height = outH;
  const fctx = frame.getContext("2d", { willReadFrequently: true });
  fctx.drawImage(image, sx, sy, sw, sh, 0, 0, outW, outH);
  const pixels = fctx.getImageData(0, 0, outW, outH);
  const data = pixels.data;
  const visited = new Uint8Array(outW * outH);
  const stack = new Int32Array(outW * outH);
  let stackSize = 0;
  const isBackground = (index) => {
    const red = data[index];
    const green = data[index + 1];
    const blue = data[index + 2];
    return (
      Math.min(red, green, blue) > 158 &&
      Math.max(red, green, blue) - Math.min(red, green, blue) < 38
    );
  };
  const addBackground = (pixel) => {
    if (!visited[pixel] && isBackground(pixel * 4)) {
      visited[pixel] = 1;
      stack[stackSize++] = pixel;
    }
  };
  for (let x = 0; x < outW; x++) {
    addBackground(x);
    addBackground((outH - 1) * outW + x);
  }
  for (let y = 0; y < outH; y++) {
    addBackground(y * outW);
    addBackground(y * outW + outW - 1);
  }
  while (stackSize) {
    const pixel = stack[--stackSize];
    data[pixel * 4 + 3] = 0;
    const x = pixel % outW;
    const y = Math.floor(pixel / outW);
    if (x > 0) addBackground(pixel - 1);
    if (x + 1 < outW) addBackground(pixel + 1);
    if (y > 0) addBackground(pixel - outW);
    if (y + 1 < outH) addBackground(pixel + outW);
  }
  if (isolate) {
    // Keep only the opaque blob connected to the frame centre (drops neighbour fragments).
    const keep = new Uint8Array(outW * outH);
    const cx = Math.floor(outW / 2);
    const cy = Math.floor(outH / 2);
    let seed = -1;
    for (let rad = 0; rad < 30 && seed < 0; rad++) {
      for (let dy = -rad; dy <= rad && seed < 0; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const p = (cy + dy) * outW + cx + dx;
          if (data[p * 4 + 3] > 0) {
            seed = p;
            break;
          }
        }
      }
    }
    if (seed >= 0) {
      stackSize = 0;
      keep[seed] = 1;
      stack[stackSize++] = seed;
      const visit = (p) => {
        if (!keep[p] && data[p * 4 + 3] > 0) {
          keep[p] = 1;
          stack[stackSize++] = p;
        }
      };
      while (stackSize) {
        const p = stack[--stackSize];
        const x = p % outW;
        const y = Math.floor(p / outW);
        if (x > 0) visit(p - 1);
        if (x + 1 < outW) visit(p + 1);
        if (y > 0) visit(p - outW);
        if (y + 1 < outH) visit(p + outW);
      }
      for (let p = 0; p < outW * outH; p++) {
        if (!keep[p]) {
          data[p * 4 + 3] = 0;
        }
      }
    }
  }
  fctx.putImageData(pixels, 0, 0);
  return frame;
}

function prepareAnglerFrames() {
  if (IMG.anglerSwim.complete && IMG.anglerSwim.naturalWidth && !ANGLER_SWIM_FRAMES.length) {
    const frameWidth = IMG.anglerSwim.naturalWidth / 7;
    ANGLER_SWIM_FRAMES = Array.from({ length: 7 }, (_, i) =>
      makeKeyedFrame(IMG.anglerSwim, i * frameWidth, 292, frameWidth, 250, 220, 250),
    );
  }
  if (IMG.anglerOrbit.complete && IMG.anglerOrbit.naturalWidth && !ANGLER_ORBIT_FRAMES.length) {
    // Measured frame centres (sheet frames are not evenly spaced).
    const centers = [
      [70, 186, 302, 422, 561, 700, 829, 968, 1100, 1222, 1336, 1458],
      [72, 202, 332, 461, 585, 707, 829, 951, 1089, 1222, 1349, 1464],
      [70, 186, 310, 441, 579, 726, 866, 990, 1121, 1243, 1363, 1463],
    ];
    const rowY = [118, 345, 590];
    // Measured lamp-bulb positions on the 1536x864 sheet, one per frame.
    const lamps = [
      [72, 160],
      [198, 158],
      [328, 157],
      [465, 157],
      [605, 157],
      [745, 157],
      [884, 157],
      [1026, 157],
      [1160, 157],
      [1287, 157],
      [1364, 172],
      [1514, 157],
      [42, 385],
      [170, 382],
      [288, 380],
      [425, 380],
      [558, 380],
      [697, 378],
      [828, 378],
      [955, 378],
      [1052, 382],
      [1185, 383],
      [1318, 383],
      [1443, 383],
      [114, 628],
      [230, 628],
      [355, 627],
      [485, 628],
      [618, 627],
      [710, 628],
      [830, 628],
      [952, 628],
      [1078, 628],
      [1210, 628],
      [1338, 630],
      [1462, 632],
    ];
    ANGLER_LAMPS = lamps.map(([lx, ly], i) => {
      const row = Math.floor(i / 12);
      const left = Math.max(0, Math.min(1536 - 160, centers[row][i % 12] - 80));
      return { x: (lx - (left + 80)) / 160, y: (ly - (rowY[row] + 80)) / 160 };
    });
    const sx = IMG.anglerOrbit.naturalWidth / 1536;
    const sy = IMG.anglerOrbit.naturalHeight / 864;
    // Wide crop so tails/lamps never clip; neighbour fragments are removed by isolate.
    const fw = 160;
    const fh = 160;
    ANGLER_ORBIT_FRAMES = Array.from({ length: 36 }, (_, i) => {
      const row = Math.floor(i / 12);
      const cx = centers[row][i % 12];
      const left = Math.max(0, Math.min(1536 - fw, cx - fw / 2));
      return makeKeyedFrame(
        IMG.anglerOrbit,
        left * sx,
        rowY[row] * sy,
        fw * sx,
        fh * sy,
        fw,
        fh,
        true,
      );
    });
  }
}
IMG.anglerSwim.addEventListener("load", prepareAnglerFrames);
IMG.anglerOrbit.addEventListener("load", prepareAnglerFrames);
prepareAnglerFrames();

// ---------- deep-sea animals (original Meshy sprite sheets, background keyed out) ----------
const ANIMALS = {
  orca: {
    src: "meshy_ai_orca_spritesheet_clean.png",
    cols: 4,
    rows: 4,
    min: 0,
    max: 300,
    size: 430,
    faceRight: true,
    fps: 10,
    fact: "This is an orca. It is the largest dolphin species.",
  },
  leatherback: {
    src: "meshy_ai_clean-leatherback-swimming-sprites.png",
    cols: 5,
    rows: 2,
    min: 0,
    max: 1300,
    size: 200,
    faceRight: true,
    fps: 7,
    fact: "This is a leatherback sea turtle. It breathes air, but often dives more than 1km deep.",
  },
  sperm: {
    src: "meshy_ai_realistic-sperm-whale-sprite-sheet.png",
    cols: 5,
    rows: 2,
    min: 0,
    max: 2250,
    size: 540,
    faceRight: false,
    fps: 6,
    fact: "This is a sperm whale. It is the largest toothed predator.",
  },
  gulper: {
    src: "meshy_ai_realistic-gulper-eel-sprite-sheet.png",
    cols: 5,
    rows: 2,
    min: 500,
    max: 3000,
    size: 250,
    faceRight: false,
    fps: 8,
    fact: "This is a gulper eel. It\u2019s whip like tail has pink bioluminescence.",
  },
  tripod: {
    src: "meshy_ai_realistic-tripod-fish-sprite-sheet.png",
    cols: 5,
    rows: 2,
    min: 400,
    max: 5000,
    size: 190,
    faceRight: false,
    fps: 6,
    fact: "This is a tripod fish. It actually uses its stilts to walk on the ocean floor.",
  },
  dumbo: {
    src: "meshy_ai_realistic-dumbo-octopus-sprite-sheet.png",
    cols: 5,
    rows: 2,
    min: 1000,
    max: 7000,
    size: 150,
    faceRight: false,
    fps: 7,
    fact: "This is a dumbo octopus. It is very cute.",
  },
  comb: {
    src: "meshy_ai_realistic-comb-jelly-sprite-sheet.png",
    cols: 5,
    rows: 2,
    min: 1500,
    max: 7000,
    size: 110,
    faceRight: true,
    fps: 7,
    soft: 70,
    fact: "This is a comb jelly. Comb jellies are not related to jellyfish, can be between 1.5 mm to 1.5 m big and are predators.",
  },
  snailfish: {
    src: "meshy_ai_realistic-mariana-snailfish-sprite-sheet.png",
    cols: 5,
    rows: 2,
    min: 6198,
    max: 8178,
    size: 170,
    faceRight: true,
    fps: 8,
    fact: "This is a mariana snailfish. It\u2019s cells contain a chemical that make it more durable under the extreme pressure of the deep sea.",
  },
  amphipod: {
    src: "meshy_ai_realistic-hadal-amphipod-sprite-sheet.png",
    cols: 5,
    rows: 2,
    min: 4700,
    max: 10817,
    size: 150,
    faceRight: false,
    fps: 8,
    fact: "This is a hadal amphipod. In the hadal zone amphipods are bigger than in the shallow sea due to deep-sea gigantism",
  },
};

// Splits a 1D occupancy profile into `count` content bands (gaps = empty runs).
// Returns null if the sheet doesn't split cleanly.
function findBands(profile, count, minGap) {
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

function keySheet(img, def) {
  const IW = img.naturalWidth,
    IH = img.naturalHeight;
  const sc = document.createElement("canvas");
  sc.width = IW;
  sc.height = IH;
  const sx = sc.getContext("2d", { willReadFrequently: true });
  sx.drawImage(img, 0, 0);
  const px = sx.getImageData(0, 0, IW, IH);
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
  const dist = (p) =>
    Math.max(Math.abs(d[p * 4] - br), Math.abs(d[p * 4 + 1] - bg), Math.abs(d[p * 4 + 2] - bb));
  // Flood ONLY through true background (tight threshold) from the sheet border, so
  // nothing inside an outlined body (white bellies, translucent jelly) is ever cleared.
  const hardT = def.soft ? 22 : 26;
  const bgMask = new Uint8Array(N);
  const stack = new Int32Array(N);
  let n = 0;
  const add = (p) => {
    if (!bgMask[p] && dist(p) < hardT) {
      bgMask[p] = 1;
      stack[n++] = p;
    }
  };
  for (let x = 0; x < IW; x++) {
    add(x);
    add((IH - 1) * IW + x);
  }
  for (let y = 0; y < IH; y++) {
    add(y * IW);
    add(y * IW + IW - 1);
  }
  while (n) {
    const p = stack[--n];
    const x = p % IW;
    if (x > 0) add(p - 1);
    if (x + 1 < IW) add(p + 1);
    if (p >= IW) add(p - IW);
    if (p + IW < N) add(p + IW);
  }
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
  const rects = [];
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
  const ctr = (r) => [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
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
        let s = 0;
        for (let y = ay0; y <= ay1; y++) {
          const ty = y + oy;
          if (ty < ly0 || ty > ly1) continue;
          for (let x = ax0; x <= ax1; x++) {
            const tx = x + ox;
            if (tx < lx0 || tx > lx1) continue;
            if (dm[y * DW + x] && dm[ty * DW + tx]) s++;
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
    const fx = f.getContext("2d");
    const dx = r.x0 - offs[i][0] - ux0 + 1,
      dy = r.y0 - offs[i][1] - uy0 + 1;
    const w = r.x1 - r.x0 + 1,
      h = r.y1 - r.y0 + 1;
    fx.drawImage(sc, r.x0, r.y0, w, h, dx, dy, w, h);
    return f;
  });
}

for (const id of Object.keys(ANIMALS)) {
  const def = ANIMALS[id];
  def.frames = [];
  def.img = loadImage(def.src);
  const prep = () => {
    if (!def.frames.length && def.img.naturalWidth) {
      try {
        def.frames = keySheet(def.img, def);
      } catch {
        def.frames = [];
      }
    }
  };
  def.img.addEventListener("load", prep);
  prep();
}

function drawAnimal(def, frameIdx, x, y, w, rot, flip) {
  const f = def.frames.length ? def.frames[frameIdx % def.frames.length] : null;
  if (!f) return;
  const h = (w * f.height) / f.width;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(f, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawAnglerFrame(frames, index, x, y, w, h) {
  const frame = frames.length ? frames[index % frames.length] : null;
  if (frame) {
    ctx.drawImage(frame, x - w / 2, y - h / 2, w, h);
  } else {
    drawSprite(IMG.angler, x, y, w);
  }
}

function drawSprite(im, x, y, w, rot = 0, flip = false) {
  if (!im.complete || !im.naturalWidth) {
    ctx.fillStyle = "#5a7";
    ctx.beginPath();
    ctx.arc(x, y, w / 3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const h = (w * im.naturalHeight) / im.naturalWidth;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  if (flip) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(im, -w / 2, -h / 2, w, h);
  ctx.restore();
}

const shadowImg = document.createElement("canvas");
shadowImg.width = 128;
shadowImg.height = 64;
{
  const s = shadowImg.getContext("2d");
  const g = s.createRadialGradient(64, 32, 0, 64, 32, 64);
  g.addColorStop(0, "rgba(0,0,10,0.55)");
  g.addColorStop(1, "rgba(0,0,10,0)");
  s.fillStyle = g;
  s.scale(1, 0.5);
  s.fillRect(0, 0, 128, 128);
}
function drawShadow(x, y, w) {
  ctx.drawImage(shadowImg, x - w / 2, y - w / 4 + 10, w, w / 2);
}

// ---------- audio ----------
const music = new Audio(assetUrl("abyss-music.mp3"));
music.loop = true;
music.volume = 0.5;
const sfx = {
  dash: new Audio(assetUrl("dash.mp3")),
  hit: new Audio(assetUrl("hit.mp3")),
  chomp: new Audio(assetUrl("beast-chomp.mp3")),
};
sfx.chomp.volume = 1;
let audioUnlocked = false;
function unlockAudio() {
  if (audioUnlocked) {
    return;
  }
  audioUnlocked = true;
  music.play().catch(() => {});
}
function playSfx(name) {
  const a = sfx[name];
  a.currentTime = 0;
  a.play().catch(() => {});
}

// ---------- meta progression ----------
const META_DEFS = [
  { id: "air", name: "Bigger Tank", desc: "+45 max air", max: 5 },
  { id: "fins", name: "Fins", desc: "+15% steering", max: 4 },
  { id: "dash", name: "Jet Kick", desc: "-12% dash cooldown", max: 4 },
  { id: "lamp", name: "Headlamp", desc: "+120 light radius", max: 5 },
  { id: "calm", name: "Calm Breath", desc: "-12% disturbance", max: 4 },
  { id: "weight", name: "Lead Weights", desc: "+20% sinking speed", max: 5 },
];
let meta = { xp: 0, best: 0, lv: {} };
try {
  const saved = JSON.parse(localStorage.getItem("abyssal-meta"));
  if (saved) {
    meta = saved;
  }
} catch {
  // ignore
}
function saveMeta() {
  localStorage.setItem("abyssal-meta", JSON.stringify(meta));
}
function lvl(id) {
  return meta.lv[id] || 0;
}
function metaCost(id) {
  return 60 * (lvl(id) + 1);
}

// ---------- content ----------
const MILESTONES = [
  {
    d: 200,
    title: "Twilight Zone begins",
    facts: ["Sunlight fades fast from here on. It gets harder to see."],
  },
  {
    d: 332.35,
    label: "332.35 m",
    title: "Deepest scuba dive ever",
    facts: ["Record set by Egyptian Ahmed Gabr in 2014."],
  },
  { d: 1000, title: "Midnight Zone begins", facts: ["No sunlight can reach this deep."] },
  { d: 3800, title: "The Titanic", facts: ["This is the depth where the Titanic lies."] },
  { d: 4000, title: "Abyssal Zone begins", facts: ["It\u2019s near freezing."] },
  {
    d: 6000,
    title: "Hadal Zone begins",
    facts: ["More people have been to the moon than to the Hadal Zone."],
  },
  {
    d: 10916,
    title: "Deepest point a human ever reached",
    facts: ["Submarine expedition in 1960."],
  },
  {
    d: 10935,
    label: "10,935 \u00b1 6 m",
    title: "Challenger Deep",
    facts: ["You have reached the deepest spot of the Mariana Trench."],
    final: true,
  },
];
const ZONES = [
  { d: 0, name: "Sunlight Zone" },
  { d: 200, name: "Twilight Zone" },
  { d: 1000, name: "Midnight Zone" },
  { d: 4000, name: "Abyssal Zone" },
  { d: 6000, name: "Hadal Zone" },
];
function zoneAt(depth) {
  let z = ZONES[0];
  for (const q of ZONES) if (depth >= q.d) z = q;
  return z;
}

// Final quiz: [source, question, correct, wrong, wrong]
const QUIZ_BANK = [
  ["m200", "At what depth does the Twilight Zone begin?", "200 m", "50 m", "1,000 m"],
  [
    "m332.35",
    "Who set the record for the deepest scuba dive ever?",
    "Ahmed Gabr",
    "James Cameron",
    "Jacques Cousteau",
  ],
  [
    "m1000",
    "Why is the Midnight Zone pitch black?",
    "No sunlight can reach that deep",
    "The water is full of ink",
    "Fish block the light",
  ],
  [
    "m3800",
    "What lies at about 3,800 m deep?",
    "The Titanic",
    "An underwater volcano",
    "The deepest point on Earth",
  ],
  [
    "m4000",
    "What is the water like in the Abyssal Zone?",
    "Near freezing",
    "Boiling hot",
    "Warm like a bath",
  ],
  [
    "m6000",
    "Which is true about the Hadal Zone?",
    "More people have been to the moon than there",
    "It is full of sunlight",
    "It starts at 600 m",
  ],
  ["m10916", "When did humans first reach 10,916 m?", "1960", "2014", "1912"],
  ["orca", "What is the orca?", "The largest dolphin species", "A small shark", "A type of seal"],
  [
    "leatherback",
    "How deep does the leatherback sea turtle often dive?",
    "More than 1 km",
    "Only 10 m",
    "It cannot dive",
  ],
  [
    "sperm",
    "The sperm whale is the largest\u2026",
    "Toothed predator",
    "Fish in the sea",
    "Jellyfish",
  ],
  ["gulper", "What color is the glow on a gulper eel\u2019s tail?", "Pink", "Green", "Blue"],
  [
    "tripod",
    "What does the tripod fish use its stilts for?",
    "Walking on the ocean floor",
    "Catching birds",
    "Fighting sharks",
  ],
  [
    "comb",
    "Which is true about comb jellies?",
    "They are not related to jellyfish",
    "They are a kind of jellyfish",
    "They are plants",
  ],
  [
    "snailfish",
    "What helps the Mariana snailfish survive the pressure?",
    "A chemical in its cells",
    "A hard shell",
    "Air bubbles in its body",
  ],
  [
    "amphipod",
    "Why are hadal amphipods bigger than shallow ones?",
    "Deep-sea gigantism",
    "They eat whales",
    "The cold makes them swell",
  ],
];
const OCTO_SPEECH = [
  "Oh human! Perfect timing, I just got all the spices ready.",
  "But you came here as a brave effort to save your species from a threat you call \u201cclimate change\u201d. I want to reward that bravery.",
  "I am very powerful and I could help you save your world. But only if you prove that you also have appreciation for my world. \u2026.",
  "Otherwise I will eat you.",
  "So, little diver\u2026 answer my questions about the deep. Get them all right and I will help you. Get one wrong, and you are dinner.",
];
// Pages 0..3 are the transcription of the final voice line; skipping past page 3 cuts the audio.
const OCTO_VOICE_LAST_PAGE = 3;

const RIDDLES = [
  {
    q: "I have a mouth but never speak, a bed but never sleep. What am I?",
    a: ["A river", "A clam", "A wreck"],
    c: 0,
  },
  {
    q: "I make my own light, yet I have no fire. Which word names me?",
    a: ["Phosphate", "Bioluminescent", "Magnetic"],
    c: 1,
  },
  {
    q: "The deeper you go, the more of me presses on you. What am I?",
    a: ["Darkness", "Silence", "Pressure"],
    c: 2,
  },
  {
    q: "Eight arms, three hearts, blue blood. Who am I?",
    a: ["Octopus", "Crab", "Starfish"],
    c: 0,
  },
  {
    q: "Deepest point of the trench, named for a ship. What is it?",
    a: ["Titan Rift", "Challenger Deep", "Nautilus Hole"],
    c: 1,
  },
];

// Mini game depths (markers on the depth gauge).
const CHALLENGES = [{ d: 1050 }, { d: 5000 }, { d: 10935 }];

const POWERS = [
  {
    id: "fins",
    name: "Webbed Fins",
    desc: "Steer 25% faster",
    apply: (r) => {
      r.move *= 1.25;
    },
  },
  {
    id: "torch",
    name: "Flare Torch",
    desc: "Light radius +90",
    apply: (r) => {
      r.light += 90;
    },
  },
  {
    id: "tank",
    name: "Spare Tank",
    desc: "+30 max air, refill",
    apply: (r) => {
      r.maxAir += 30;
      r.air = r.maxAir;
    },
  },
  {
    id: "quiet",
    name: "Quiet Kick",
    desc: "Disturbance gain x0.6",
    apply: (r) => {
      r.distMul *= 0.6;
    },
  },
  {
    id: "jet",
    name: "Jet Boots",
    desc: "Dash cooldown x0.6",
    apply: (r) => {
      r.dashCd *= 0.6;
    },
  },
  {
    id: "patch",
    name: "Emergency Canister",
    desc: "Instantly refill 40 air",
    apply: (r) => {
      r.air = Math.min(r.maxAir, r.air + 40);
    },
  },
];
const TITANIC_POWERS = [
  {
    id: "lantern",
    name: "White Star Lantern",
    desc: "Light +150 and +20 air",
    apply: (r) => {
      r.light += 150;
      r.maxAir += 20;
      r.air += 20;
    },
  },
  {
    id: "brass",
    name: "Brass Hull Plate",
    desc: "Hits cost 40% less air",
    apply: (r) => {
      r.hitMul *= 0.6;
    },
  },
  {
    id: "whistle",
    name: "Lifeboat Whistle",
    desc: "Halve disturbance now, gain x0.75",
    apply: (r) => {
      r.dist *= 0.5;
      r.distMul *= 0.75;
    },
  },
];

// ---------- input ----------
const keys = {};
const pressed = {};
window.addEventListener("keydown", (e) => {
  unlockAudio();
  if (!keys[e.code]) {
    pressed[e.code] = true;
  }
  keys[e.code] = true;
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});
const mouse = { x: -9999, y: -9999 };
let clickPos = null;
function toDesign(e) {
  const rect = canvas.getBoundingClientRect();
  const dpr = canvas.width / rect.width;
  return {
    x: ((e.clientX - rect.left) * dpr - offX) / viewScale,
    y: ((e.clientY - rect.top) * dpr - offY) / viewScale,
  };
}
canvas.addEventListener("pointermove", (e) => {
  const p = toDesign(e);
  mouse.x = p.x;
  mouse.y = p.y;
});
canvas.addEventListener("pointerdown", (e) => {
  unlockAudio();
  const p = toDesign(e);
  mouse.x = p.x;
  mouse.y = p.y;
  clickPos = p;
});
let cheatBuf = "";
window.addEventListener("keydown", (e) => {
  if (mode !== "title" || e.key.length !== 1) return;
  cheatBuf = (cheatBuf + e.key.toLowerCase()).slice(-7);
  if (cheatBuf === "rosebud") {
    cheatBuf = "";
    meta.xp += 5000;
    saveMeta();
  }
});
function inRect(p, x, y, w, h) {
  return p && p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
}
function easeOutBack(p) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2;
}
function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}
function safeGradientOffset(v) {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}
const shopFx = META_DEFS.map(() => ({ hover: 0, pulse: 0, shake: 0 }));
function shopRect(i) {
  return { x: W / 2 - 630 + (i % 3) * 430, y: 560 + Math.floor(i / 3) * 180, w: 400, h: 160 };
}
function choiceRect(i) {
  return { x: W / 2 - 600 + i * 420, y: 330, w: 380, h: 400 };
}
const DIVE_BTN = { x: W / 2 - 260, y: 935, w: 520, h: 100 };
let diveHover = 0;
const RESET_BTN = { x: 40, y: 1000, w: 260, h: 56 };
const RESET_YES = { x: W / 2 - 280, y: 600, w: 240, h: 80 };
const RESET_NO = { x: W / 2 + 40, y: 600, w: 240, h: 80 };
let confirmReset = false;
function hit(code) {
  return pressed[code] === true;
}

// ---------- state ----------
let mode = "title"; // title, play, choice, challenge, dead, win
let run = null;
let entities = [];
let particles = [];
let pops = [];
let time = 0;
let lastXp = 0;
let flash = 0;
let shake = 0;

function newRun() {
  run = {
    depth: 0,
    x: W / 2,
    vx: 0,
    hitMul: 1,
    air: 85 + lvl("air") * 45,
    maxAir: 85 + lvl("air") * 45,
    drain: 2.1,
    sink: 50 * (1 + lvl("weight") * 0.2),
    move: 1 + lvl("fins") * 0.15,
    dashCd: 1.6 * (1 - lvl("dash") * 0.12),
    dashT: 0,
    dashing: 0,
    facing: 1,
    light: 120 + lvl("lamp") * 120,
    dist: 0,
    distMul: 1 - lvl("calm") * 0.12,
    inv: 0,
    spawnT: 1,
    airT: 4,
    pearlT: 12,
    petT: 0,
    petFound: false,
    pet: null,
    darkDone: false,
    dark: null,
    narration: null,
    msIndex: 0,
    chIndex: 0,
    titanic: false,
    beast: null,
    boss: null,
    choices: null,
    challenge: null,
    bonusXp: 0,
    timeXp: 0,
    wallOff: 0,
  };
  entities = [];
  particles = [];
  pops = [];
  mode = "play";
}

function burst(x, y, color, n = 14, speed = 220) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.7);
    particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.7,
      max: 0.7,
      color,
      r: 3 + Math.random() * 4,
    });
  }
}
function pop(x, y, text, color = "#bff") {
  pops.push({ x, y, text, color, t: 0 });
}

// ---------- spawning ----------
function spawnEntity(forceFriendly = false) {
  const d = run.depth;
  const threat = run.dist / 100;
  let roll = Math.random();
  const x = WALL + 60 + Math.random() * (W - 2 * WALL - 120);
  let type = "rock";
  let species = null;

  // Peaceful wildlife is common in calm water, but grows scarce as the trench is disturbed.
  const friendlyChance = d > 60 ? 0.3 * (1 - threat * 0.6) : 0;
  if (forceFriendly || roll < friendlyChance) {
    type = "friendly";
    // Plan ahead: pick species for the depth the diver will be at when this spawn
    // scrolls up to them, so the right animals arrive at the right depth.
    const travel = (H + 120 - 380) / (run.sink * PX);
    const pd = d + run.sink * depthRateMul(d) * travel;
    // Only the Meshy animals (the ones with fun facts) appear.
    const pool = Object.keys(ANIMALS).filter(
      (id) => pd >= ANIMALS[id].min && pd <= ANIMALS[id].max,
    );
    species = pool.length ? pool[Math.floor(Math.random() * pool.length)] : "amphipod";
  } else {
    roll = (roll - friendlyChance) / (1 - friendlyChance);
    let jellyChance = 0;
    let anglerChance = 0;
    let eelChance = 0;
    // Hostile anglerfish removed: the only anglerfish is the friendly companion.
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
    } else if (roll < jellyChance + anglerChance) {
      type = "angler";
    } else if (roll < jellyChance + anglerChance + eelChance) {
      type = "eel";
    }
  }

  if (type === "rock" && Math.random() < 0.5) {
    return; // half as many rocks
  }
  const e = {
    type,
    x,
    y: H + 120,
    t: Math.random() * 6,
    dir: Math.random() < 0.5 ? -1 : 1,
    near: false,
    species,
  };
  if (type === "rock") {
    e.size = 120 + Math.random() * 90;
    e.rad = e.size * 0.38;
    e.rot = Math.random() * 6;
  } else if (type === "friendly") {
    if (ANIMALS[species]) {
      const def = ANIMALS[species];
      e.size = def.size * (0.92 + Math.random() * 0.16);
      e.rad = species === "comb" ? e.size * 0.4 : e.size * 0.2;
      const half = e.size / 2 + 10;
      e.x = Math.max(WALL + half, Math.min(W - WALL - half, e.x));
      e.y = H + 60 + e.size * 0.4;
    } else {
      e.size = species === "turtle" ? 128 : species === "squid" ? 88 : 112;
      e.rad = species === "turtle" ? 43 : 34;
    }
    e.cautious = false;
    e.panicked = false;
    e.fleeDir = e.dir;
    e.swim = 35 + Math.random() * 35;
    e.phase = Math.random() * Math.PI * 2;
  } else if (type === "jelly") {
    e.size = 100;
    e.rad = 36;
    e.hue = Math.random() < 0.5 ? "120,255,255" : "255,120,240";
  } else if (type === "angler") {
    e.size = 140;
    e.rad = 48;
  } else {
    e.size = 230;
    e.rad = 40;
    e.x = e.dir > 0 ? WALL - 100 : W - WALL + 100;
    e.y = H + 60 + Math.random() * 200;
  }
  entities.push(e);
}

// Depth-counter speed multiplier. The screen always scrolls at the same pixel speed;
// only the metres-per-second readout changes. Early zones are dense, so metres tick
// slowly there; the huge deep zones tick faster.
function depthRateMul(d) {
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
function inSafeLookahead() {
  const r = run;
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

function spawnPickup(type) {
  const sizes = { pearl: 80, pet: 124, air: 50, anchor: 110 };
  const radii = { pearl: 40, pet: 48, air: 30, anchor: 46 };
  let x = WALL + 80 + Math.random() * (W - 2 * WALL - 160);
  if (type === "pet" || type === "anchor") {
    const side = Math.random() < 0.5 ? -1 : 1;
    x = Math.max(WALL + 90, Math.min(W - WALL - 90, run.x + side * (180 + Math.random() * 130)));
  }
  entities.push({ type, x, y: H + 80, t: 0, rad: radii[type] || 30, size: sizes[type] || 50 });
}

// ---------- darkness minigame (octopus voice guidance) ----------
const DARK_GAME_DEPTH = 1050;
const DARK_ROWS = 5;
const DARK_LANE_CALLS = [
  "All the way left!",
  "Center left!",
  "Center!",
  "Center right!",
  "All the way right!",
];
const DARK_LANE_VOICES = [
  "darkness_mini_big_left",
  "darkness_mini_little_left",
  "center",
  "darkness_mini_little_right",
  "darkness_mini_big_right",
];
// Single voice channel: a new line interrupts the previous one.
const VOICE_FILES = [
  "darkness_mini_start",
  "darkness_mini_big_left",
  "darkness_mini_little_left",
  "center",
  "darkness_mini_little_right",
  "darkness_mini_big_right",
  "failed_instruction",
  "50_disturbance",
  "100_disturbance",
  "hit_dark",
  "hit_light",
  "picked_anglerfish",
  "oxygen_upgrade",
  "weight_upgrade",
  "start_playthrough",
  "final_voice_encounter",
  "Final_voice_encounter",
  "5000m_mark",
  "8000m_mark",
  "disturbance",
];
function stopVoice() {
  if (!currentVoice) return;
  const prevEnd = currentVoice.onended;
  currentVoice.pause();
  currentVoice.onended = null;
  currentVoice = null;
  if (prevEnd) prevEnd();
}
const voices = {};
for (const name of VOICE_FILES) {
  const path = assetUrl(`${name}.mp3`);
  if (path) {
    const voice = new Audio(path);
    voice.preload = "auto";
    voices[name] = voice;
  }
}
let currentVoice = null;
function playVoice(name, onEnd) {
  const a = voices[name];
  const startLine = voices.darkness_mini_start;
  if (startLine && currentVoice === startLine && !startLine.paused && !startLine.ended) {
    return; // never cut off the darkness intro: the minigame waits for it
  }
  if (currentVoice) {
    // Interrupted lines still fire their completion callback (e.g. darkness intro gate).
    const prevEnd = currentVoice.onended;
    currentVoice.pause();
    currentVoice.onended = null;
    currentVoice = null;
    if (prevEnd) prevEnd();
  }
  if (!a) {
    if (onEnd) onEnd();
    return;
  }
  currentVoice = a;
  a.onended = () => {
    a.onended = null;
    if (onEnd) onEnd();
  };
  a.currentTime = 0;
  a.play().catch(() => {
    a.onended = null;
    if (onEnd) onEnd();
  });
}
// ---------- comb jelly maze (mini game 2) ----------
const MAZE_DEPTH = 5000;
const MAZE_ROW = 90;
const MAZE_ROWS = 24; // ~two screens tall
const MAZE_GAP = 300;
function startMaze() {
  entities = entities.filter((e) => e.type === "pet");
  const { inset } = laneGeom();
  run.maze = {
    row: 0,
    acc: MAZE_ROW,
    cx: Math.max(inset + 200, Math.min(W - inset - 200, run.x)),
    drift: 0,
    textT: 3.5,
  };
  pop(
    W / 2,
    300,
    "A swarm of comb jellies! Find the channel \u2014 don\u2019t touch them!",
    "#e6c8ff",
  );
}
function updateMaze(dt, scroll) {
  const m = run.maze;
  m.textT -= dt;
  m.acc += scroll * dt;
  const { inset } = laneGeom();
  const lo = inset + MAZE_GAP / 2 + 20;
  const hi = W - inset - MAZE_GAP / 2 - 20;
  while (m.acc >= MAZE_ROW && m.row < MAZE_ROWS) {
    m.acc -= MAZE_ROW;
    // Smooth, followable wander (steering can always keep up with ≤45 px per row).
    if (m.row > 1) {
      m.drift += (Math.random() - 0.5) * 30;
      // Ease toward the middle before/through the fork so both branches have room.
      if (m.row < 20) m.drift += (W / 2 - m.cx) * 0.05;
      m.drift = Math.max(-45, Math.min(45, m.drift));
      m.cx += m.drift;
      const flo = m.row >= 10 && m.row < 20 ? Math.max(lo, inset + 340) : lo;
      const fhi = m.row >= 10 && m.row < 20 ? Math.min(hi, W - inset - 340) : hi;
      if (m.cx < flo) {
        m.cx = Math.min(flo, m.cx + 45);
        m.drift = Math.abs(m.drift);
      }
      if (m.cx > fhi) {
        m.cx = Math.max(fhi, m.cx - 45);
        m.drift = -Math.abs(m.drift);
      }
    }
    // A fork in the middle splits into two channels that rejoin: no dead ends.
    const forkT = (m.row - 10) / 9;
    const off = forkT > 0 && forkT < 1 ? 190 * Math.sin(Math.PI * forkT) : 0;
    const gaps = off > 0 ? [m.cx - off, m.cx + off] : [m.cx];
    const y = H + 80 - m.acc;
    for (let x = inset + 20; x <= W - inset - 20; x += 86) {
      const open = gaps.some((g) => Math.abs(x - g) < (off > 0 ? 130 : MAZE_GAP / 2));
      if (open) continue;
      const jx = x + (Math.random() - 0.5) * 14;
      entities.push({
        type: "mazeJelly",
        x: jx,
        y: y + (Math.random() - 0.5) * 14,
        t: Math.random() * 6,
        size: 84,
        rad: 26,
        dir: 1,
      });
    }
    m.row++;
  }
  if (m.row >= MAZE_ROWS && !entities.some((e) => e.type === "mazeJelly" && e.y > 330)) {
    run.maze = null;
    run.mazeDone = true;
    pop(W / 2, 300, "You slipped through the swarm!", "#9fffd0");
    burst(run.x, 380, "200,170,255", 30);
  }
}
function drawMazeText() {
  const m = run.maze;
  if (!m || m.textT <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, m.textT);
  ctx.textAlign = "center";
  ctx.font = `56px ${DISPLAY}`;
  ctx.fillStyle = "#efe0ff";
  ctx.shadowColor = "rgba(180,120,255,0.8)";
  ctx.shadowBlur = 20;
  ctx.fillText("Comb Jelly Swarm", W / 2, 200);
  ctx.font = `800 26px ${BODY}`;
  ctx.fillText("Steer through the channel. Touching a jelly ends your dive.", W / 2, 250);
  ctx.restore();
}

function drawAnchor(x, y, s, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 2) * 0.15);
  ctx.strokeStyle = "#9aa6b2";
  ctx.lineWidth = s * 0.09;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, -s * 0.38, s * 0.1, 0, Math.PI * 2);
  ctx.moveTo(0, -s * 0.28);
  ctx.lineTo(0, s * 0.4);
  ctx.moveTo(-s * 0.22, -s * 0.15);
  ctx.lineTo(s * 0.22, -s * 0.15);
  ctx.moveTo(-s * 0.38, s * 0.12);
  ctx.quadraticCurveTo(-s * 0.3, s * 0.42, 0, s * 0.42);
  ctx.quadraticCurveTo(s * 0.3, s * 0.42, s * 0.38, s * 0.12);
  ctx.stroke();
  ctx.restore();
}

// ---------- final octopus quiz ----------
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function makeOptions(q, correct, wrongs) {
  const opts = shuffle([correct, ...wrongs]);
  return { q, opts, c: opts.indexOf(correct) };
}
function startQuiz() {
  const seen = run.seenAnimals || {};
  const pool = QUIZ_BANK.filter(([src]) => (src[0] === "m" ? true : seen[src]));
  const animalQs = shuffle(pool.filter(([src]) => src[0] !== "m")).slice(0, 3);
  const depthQs = shuffle(pool.filter(([src]) => src[0] === "m"));
  const chosen = shuffle([...animalQs, ...depthQs.slice(0, 5 - animalQs.length)]);
  const questions = chosen.map(([, q, c, w1, w2]) => makeOptions(q, c, [w1, w2]));
  questions.push(
    makeOptions("Which of these animals is the cutest?", "Dumbo octopus", [
      "Gulper eel",
      "Hadal amphipod",
    ]),
  );
  run.quiz = { stage: "speech", page: 0, qi: 0, questions, t: 0, picked: -1, pt: 0 };
  entities = [];
  mode = "quiz";
  playVoice(voices.final_voice_encounter ? "final_voice_encounter" : "Final_voice_encounter");
}
function quizRect(i) {
  return { x: W / 2 - 480, y: 690 + i * 110, w: 960, h: 92 };
}
function updateQuiz(dt) {
  const q = run.quiz;
  q.t += dt;
  if (q.stage === "speech") {
    if (q.t > 0.4 && (hit("Enter") || hit("Space") || clickPos)) {
      q.page++;
      q.t = 0;
      if (q.page > OCTO_VOICE_LAST_PAGE) stopVoice();
      if (q.page >= OCTO_SPEECH.length) q.stage = "question";
    }
    return;
  }
  const cur = q.questions[q.qi];
  if (q.picked >= 0) {
    q.pt += dt;
    if (q.pt > 0.9) {
      if (q.picked !== cur.c) {
        die("were eaten by the giant octopus");
        return;
      }
      q.qi++;
      q.picked = -1;
      q.pt = 0;
      q.t = 0;
      if (q.qi >= q.questions.length) {
        run.bonusXp += 500;
        mode = "win";
        finishRun();
      }
    }
    return;
  }
  for (let i = 0; i < 3; i++) {
    const r = quizRect(i);
    if (q.t > 0.4 && (hit("Digit" + (i + 1)) || inRect(clickPos, r.x, r.y, r.w, r.h))) {
      q.picked = i;
      q.pt = 0;
      if (i === cur.c) {
        burst(r.x + r.w / 2, r.y + r.h / 2, "160,255,210", 30, 400);
        playSfx("dash");
      } else {
        shake = 0.6;
        playSfx("hit");
      }
    }
  }
}
function drawQuiz() {
  const q = run.quiz;
  ctx.fillStyle = "rgba(0,4,12,0.72)";
  ctx.fillRect(0, 0, W, H);
  const bob = Math.sin(time * 1.4) * 10;
  drawSprite(IMG.octopus, W / 2, 330 + bob, 640, Math.sin(time * 0.9) * 0.03);
  ctx.save();
  ctx.fillStyle = "rgba(10,6,24,0.88)";
  ctx.strokeStyle = "rgba(210,160,255,0.6)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 560, 560, 1120, 480, 24);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "center";
  if (q.stage === "speech") {
    ctx.fillStyle = "#d9a6ff";
    ctx.font = `800 24px ${BODY}`;
    ctx.fillText("\uD83D\uDC19 THE GIANT OCTOPUS", W / 2, 610);
    ctx.fillStyle = "#f2e6ff";
    ctx.font = `600 38px ${BODY}`;
    const lines = wrapLines(OCTO_SPEECH[q.page], 1000);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 700 + i * 52));
    ctx.fillStyle = "rgba(220,200,255,0.6)";
    ctx.font = `800 22px ${BODY}`;
    ctx.fillText("ENTER / click to continue", W / 2, 1010);
  } else {
    const cur = q.questions[q.qi];
    ctx.fillStyle = "#d9a6ff";
    ctx.font = `800 22px ${BODY}`;
    ctx.fillText(`QUESTION ${q.qi + 1} / ${q.questions.length}`, W / 2, 605);
    ctx.fillStyle = "#f2e6ff";
    ctx.font = `600 36px ${BODY}`;
    const lines = wrapLines(cur.q, 1040);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 650 + i * 40 - (lines.length - 1) * 20));
    cur.opts.forEach((o, i) => {
      const r = quizRect(i);
      const over = q.picked < 0 && inRect(mouse, r.x, r.y, r.w, r.h);
      let fill = over ? "rgba(90,60,140,0.95)" : "rgba(40,24,70,0.9)";
      if (q.picked >= 0 && i === q.picked)
        fill = i === cur.c ? "rgba(30,140,90,0.95)" : "rgba(170,30,50,0.95)";
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 18);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `600 32px ${BODY}`;
      ctx.fillText(`[${i + 1}]  ${o}`, W / 2, r.y + 58);
    });
  }
  ctx.restore();
}

function laneGeom() {
  const inset = Math.max(0, wallInset(run.depth));
  const lw = (W - 2 * inset) / 5;
  return { inset, lw };
}
const DARK_REACT_TIME = 2.7;
function startDarkGame() {
  const d = {
    row: 0,
    t: 0.6,
    lastSafe: 2,
    text: "In this darkness, the voice will guide you",
    textT: 3,
    endT: -1,
    intro: true,
    introMax: 20,
  };
  run.dark = d;
  // The minigame waits until the intro voice line has finished.
  playVoice("darkness_mini_start", () => {
    d.intro = false;
  });
}
function updateDarkGame(dt) {
  const d = run.dark;
  if (d.intro) {
    d.introMax -= dt;
    d.textT = Math.max(d.textT, 0.6);
    if (d.introMax > 0) return;
    d.intro = false;
  }
  d.textT -= dt;
  if (d.endT >= 0) {
    d.endT -= dt;
    if (d.endT <= 0) {
      run.dark = null;
      run.darkDone = true;
      run.petFound = true;
      spawnPickup("pet");
      pop(W / 2, 330, "A tiny light flickers below…", "#ffe2a0");
    }
    return;
  }
  d.t -= dt;
  if (d.t <= 0 && d.row < DARK_ROWS) {
    let safe;
    do {
      safe = Math.floor(Math.random() * 5);
    } while (safe === d.lastSafe && Math.random() < 0.8);
    const { inset, lw } = laneGeom();
    // Dark rocks rise at a fixed speed so the reaction time (~2.7 s) is the same at any sink speed.
    const y = H + 120;
    const vy = (y - 380) / DARK_REACT_TIME;
    for (let i = 0; i < 5; i++) {
      if (i === safe) continue;
      const size = lw * 1.25;
      entities.push({
        type: "rock",
        darkRock: true,
        vy,
        x: inset + lw * (i + 0.5),
        y,
        t: 0,
        size,
        rad: size * 0.38,
        rot: Math.random() * 6,
        dir: 1,
      });
    }
    let call = DARK_LANE_CALLS[safe];
    if (safe === 2 && d.lastSafe === 2) call = "Stay in the center!";
    d.lastSafe = safe;
    d.text = call;
    d.textT = 2.6;
    playVoice(DARK_LANE_VOICES[safe]);
    d.row++;
    d.t = 3.2;
  }
  if (d.row >= DARK_ROWS && !entities.some((e) => e.darkRock && e.y > 150)) {
    d.endT = 1.6;
    d.text = "You made it! Now… look for the little light.";
    d.textT = 3;
  }
}
function drawDarkGame() {
  const d = run.dark;
  if (!d || d.textT <= 0) return;
  const a = Math.min(1, d.textT * 2);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = "center";
  ctx.font = `800 26px ${BODY}`;
  ctx.fillStyle = "#d9a6ff";
  ctx.fillText("🐙 THE OCTOPUS WHISPERS", W / 2, 160);
  ctx.font = `64px ${DISPLAY}`;
  ctx.shadowColor = "rgba(180,120,255,0.8)";
  ctx.shadowBlur = 20;
  ctx.fillStyle = "#f2e6ff";
  ctx.fillText(d.text, W / 2, 235);
  ctx.restore();
}
// Light upgrades only matter once the anglerfish lends its lamp.
function effLight() {
  if (!run) return 120;
  if (run.dark) return 85;
  // Once bonded, every point of headlamp upgrade counts double, plus a bonus.
  return run.pet ? 160 + (run.light - 120) * 2 : 120;
}

// ---------- player damage / disturbance ----------
function damage(amount, cause, seen = true) {
  if (run.inv > 0) {
    return;
  }
  if (run.dark) {
    playVoice("failed_instruction");
  } else {
    playVoice(seen ? "hit_light" : "hit_dark");
  }
  const loss = Math.round(amount * run.hitMul);
  run.air -= loss;
  run.inv = 1.5;
  flash = 0.4;
  shake = 0.4;
  playSfx("hit");
  burst(run.x, 380, "255,90,90", 20);
  burst(run.x, 360, "210,240,255", 16, 260);
  pop(run.x, 320, "-" + loss + " air", "#ff8080");
  if (run.air <= 0) {
    run.air = 0;
    die(cause);
  }
}
function disturb(amount) {
  if (run.beast) {
    return 0;
  }
  const before = run.dist;
  run.dist = Math.min(100, run.dist + amount * run.distMul);
  if (!run.saidFirstDist && run.dist > before) {
    run.saidFirstDist = true;
    playVoice("disturbance");
  }
  if (!run.said50 && before < 50 && run.dist >= 50) {
    run.said50 = true;
    playVoice("50_disturbance");
  }
  if (run.dist >= 100) {
    playVoice("100_disturbance");
    const gap0 = Math.max(400, 10935 - run.depth);
    run.beast = { gap: gap0, gap0, speed: gap0 / (28 / 1.5), eat: -1, camScroll: 0 };
    pop(W / 2, 300, "SOMETHING BELOW HAS WOKEN", "#ff5050");
    shake = 1;
  }
  return run.dist - before;
}

function die(cause) {
  mode = "dead";
  run.cause = cause;
  finishRun();
}
function finishRun() {
  lastXp = Math.floor(run.timeXp) + run.bonusXp;
  meta.xp += lastXp;
  meta.best = Math.max(meta.best, Math.floor(run.depth));
  saveMeta();
}

// ---------- powerup choice ----------
function openChoice() {
  const pool = POWERS.slice();
  if (run.titanic) {
    pool.push(...TITANIC_POWERS, ...TITANIC_POWERS);
  }
  const picks = [];
  while (picks.length < 3 && pool.length) {
    const p = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    if (!picks.find((q) => q.id === p.id)) {
      picks.push(p);
    }
  }
  run.choices = picks;
  run.choiceFx = { t: 0, picked: -1, pt: 0, hover: picks.map(() => 0) };
  mode = "choice";
  shake = 0.25;
}

// ---------- challenges ----------
// oxlint-disable-next-line no-unused-vars -- Retain the Rosebud challenge entry point for future use.
function startChallenge(def) {
  entities = entities.filter((e) => e.type === "pearl" || e.type === "air");
  burst(W / 2, H / 2, "150,220,255", 30, 400);
  if (def.type === "boss") {
    run.boss = { title: def.title, t: 20, max: 20, x: W / 2, shotT: 1, hp: 1 };
    pop(W / 2, 250, def.title + " - survive!", "#ffd070");
    return;
  }
  const ch = { def, t: def.type === "qte" ? 8 : 15 };
  if (def.type === "riddle") {
    ch.riddle = RIDDLES[Math.floor(Math.random() * RIDDLES.length)];
  } else {
    const opts = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
    ch.seq = [];
    for (let i = 0; i < 6; i++) {
      ch.seq.push(opts[Math.floor(Math.random() * 4)]);
    }
    ch.pos = 0;
  }
  run.challenge = ch;
  mode = "challenge";
}
function endChallenge(success) {
  mode = "play";
  run.challenge = null;
  if (success) {
    run.air = run.maxAir;
    run.bonusXp += 60;
    pop(W / 2, 300, "Challenge cleared! +60 XP, air refilled", "#9fffd0");
    burst(run.x, 380, "160,255,210", 30);
  } else {
    run.inv = 0;
    damage(55, "failed a trial of the deep");
  }
}

function updateChallenge(dt) {
  const ch = run.challenge;
  ch.t -= dt;
  if (ch.riddle) {
    for (let i = 0; i < 3; i++) {
      if (hit("Digit" + (i + 1))) {
        endChallenge(i === ch.riddle.c);
        return;
      }
    }
  } else {
    for (const k of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
      if (hit(k)) {
        if (k === ch.seq[ch.pos]) {
          ch.pos++;
          burst(W / 2 - 300 + ch.pos * 100, 560, "255,220,120", 8);
          if (ch.pos >= ch.seq.length) {
            endChallenge(true);
            return;
          }
        } else {
          endChallenge(false);
          return;
        }
      }
    }
  }
  if (ch.t <= 0) {
    endChallenge(false);
  }
}

// ---------- main update ----------
function updatePlay(dt) {
  const r = run;
  const bossOn = !!r.boss;
  const narr = r.narration;

  // being eaten: freeze everything else
  if (r.beast && r.beast.eat >= 0) {
    r.beast.eat += dt;
    shake = Math.max(shake, 1.2);
    if (r.beast.eat >= 0.75) {
      shake = 2;
      die("were devoured by the thing at the bottom");
    }
    return;
  }

  // movement
  let ax = 0;
  if (keys.KeyA || keys.ArrowLeft) {
    ax -= 1;
  }
  if (keys.KeyD || keys.ArrowRight) {
    ax += 1;
  }
  if (ax !== 0) {
    r.facing = ax;
  }
  r.vx += ax * 2600 * r.move * dt;
  r.vx *= Math.pow(0.02, dt);
  r.dashT -= dt;
  if ((hit("Space") || hit("ShiftLeft") || hit("ShiftRight")) && r.dashT <= 0) {
    r.dashT = r.dashCd;
    r.dashing = 0.25;
    r.vx = r.facing * 1500 * r.move;
    r.inv = Math.max(r.inv, 0.3);
    playSfx("dash");
    burst(r.x, 380, "200,240,255", 12, 150);
    for (const e of entities) {
      if (["jelly", "angler", "eel"].includes(e.type) && Math.hypot(e.x - r.x, e.y - 380) < 260) {
        disturb(6);
      }
    }
  }
  r.dashing -= dt;
  r.x += r.vx * dt;
  const inset = Math.max(0, wallInset(r.depth));
  if (r.x < inset + 40) {
    r.x = inset + 40;
    r.vx = 0;
  }
  if (r.x > W - inset - 40) {
    r.x = W - inset - 40;
    r.vx = 0;
  }
  r.age = (r.age || 0) + dt;
  r.inv -= dt;

  // sinking
  const sinkMs = bossOn || r.atBottom ? 0 : r.sink;
  // The depth counter holds still during cinematic banners and the jelly maze.
  if (!narr && !r.maze) {
    r.depth = Math.min(BOTTOM, r.depth + sinkMs * depthRateMul(r.depth) * dt);
  }
  // XP accrues with time spent diving, at a rate that grows with depth
  r.timeXp += 2.2 * (1 + r.depth / 2000) * dt;
  const scroll = sinkMs * PX;
  r.wallOff += scroll * dt;
  // No air loss during cinematic zone banners
  if (!narr && !r.dark && !r.maze) {
    r.air -= r.drain * dt;
  }
  if (r.air <= 0) {
    r.air = 0;
    die("ran out of air");
    return;
  }
  r.dist = Math.max(0, r.dist - (r.beast ? 0 : 1.5 * dt));

  // milestones (cinematic safe spaces)
  if (!narr && r.msIndex < MILESTONES.length && r.depth >= MILESTONES[r.msIndex].d) {
    const m = MILESTONES[r.msIndex];
    r.msIndex++;
    r.depth = m.d;
    r.narration = { m, t: 7 };
    if (m.d === 3800) {
      r.titanic = true;
    }
    if (m.final) {
      r.atBottom = true;
    }
  }
  if (narr) {
    narr.t -= dt;
    if (narr.t <= 0) {
      r.narration = null;
      if (narr.m.d === 332.35) {
        r.anchorT = 2.5; // shortly after: find an anchor
      }
      if (narr.m.final) {
        startQuiz();
        return;
      }
    }
  }
  if (!r.said5000 && r.depth >= 5000) {
    r.said5000 = true;
    playVoice("5000m_mark");
  }
  if (!r.said8000 && r.depth >= 8000) {
    r.said8000 = true;
    playVoice("8000m_mark");
  }
  if (r.anchorT > 0 && !r.narration) {
    r.anchorT -= dt;
    if (r.anchorT <= 0) {
      spawnPickup("anchor");
    }
  }

  // comb jelly maze
  if (!narr && !r.maze && !r.mazeDone && !r.dark && r.depth >= MAZE_DEPTH) {
    startMaze();
  }
  if (r.maze) {
    updateMaze(dt, scroll);
  }

  // darkness minigame
  if (!narr && !bossOn && !r.dark && !r.darkDone && r.depth >= DARK_GAME_DEPTH) {
    startDarkGame();
  }
  if (r.dark) {
    updateDarkGame(dt);
  }

  // spawns
  if (!narr && !bossOn && !r.dark && !r.maze && !r.atBottom) {
    r.spawnT -= dt;
    if (r.spawnT <= 0) {
      const threat = r.dist / 100;
      const rate = (1.6 + r.depth / 2500) * (1 + 1.2 * threat ** 1.3);
      r.spawnT = 0.6 / rate;
      if (!inSafeLookahead()) {
        spawnEntity();
      }
    }
    // Keep sea life around: always at least one (two in the shallows) animal on its way.
    r.lifeT = (r.lifeT || 0) - dt;
    if (r.lifeT <= 0 && !inSafeLookahead()) {
      const want = r.depth < 600 ? 2 : 1;
      const have = entities.filter((e) => e.type === "friendly" && !e.panicked && e.y > -60).length;
      if (have < want) {
        spawnEntity(true);
        r.lifeT = 0.8 + Math.random() * 0.8;
      }
    }
  }
  const pickupsOk =
    !r.dark &&
    !narr &&
    !r.atBottom &&
    !inSafeLookahead() &&
    (r.darkDone ||
      (DARK_GAME_DEPTH - r.depth) / (r.sink * depthRateMul(r.depth)) >
        (H + 420) / (r.sink * PX) + 0.3);
  r.airT -= dt;
  if (r.airT <= 0 && pickupsOk) {
    r.airT = (5 + Math.random() * 3) / 1.2;
    spawnPickup("air");
  }
  r.pearlT -= dt;
  if (r.pearlT <= 0 && !bossOn && pickupsOk) {
    r.pearlT = 18 + Math.random() * 10;
    spawnPickup("pearl");
  }
  if (r.pet) {
    r.pet.angle = (r.pet.angle + dt * 1.05 + Math.PI * 2) % (Math.PI * 2);
    const orbitLimit = Math.max(65, wallInset(r.depth) + 72);
    const targetX = Math.max(
      orbitLimit,
      Math.min(W - orbitLimit, r.x + Math.cos(r.pet.angle) * 105),
    );
    const targetY = 380 + Math.sin(r.pet.angle) * 55;
    r.pet.x += (targetX - r.pet.x) * Math.min(1, dt * 4.2);
    r.pet.y += (targetY - r.pet.y) * Math.min(1, dt * 4.2);
  }

  // boss
  if (bossOn) {
    updateBoss(dt);
  }

  // beast
  if (r.beast) {
    const b = r.beast;
    // rises fast all the way, and strikes even faster in the final stretch
    const v = b.gap * PX < 1400 ? Math.max(b.speed, 750) : b.speed;
    b.gap -= v * dt;
    b.camScroll += v * dt;
    if (b.gap <= 0) {
      b.gap = 0;
      b.eat = 0;
      r.inv = 0;
      shake = 2.5;
      flash = 1;
      playSfx("chomp");
      return;
    }
  }

  // entities
  for (const e of entities) {
    e.t += dt;
    e.y -= (e.darkRock ? e.vy : scroll) * dt;
    if (e.type === "jelly") {
      e.x += Math.sin(e.t * 1.3) * 40 * dt;
      e.y += Math.sin(e.t * 2) * 30 * dt - 20 * dt;
    } else if (e.type === "angler") {
      e.x += Math.sign(r.x - e.x) * 70 * dt;
      e.dir = r.x < e.x ? -1 : 1;
    } else if (e.type === "eel") {
      e.x += e.dir * 380 * dt;
      e.y -= 40 * dt;
    } else if (e.type === "friendly") {
      // Animals never turn around: they always swim the way they face (e.dir).
      if (e.panicked) {
        e.y -= 330 * dt;
        e.x += e.dir * 260 * dt;
        e.panicFlash = Math.max(0, e.panicFlash - dt);
      } else {
        e.x += e.dir * (e.swim || 50) * (e.cautious ? 2 : 1) * dt;
        e.y += Math.sin(e.t * 1.7 + e.phase) * 22 * dt;
      }
    } else if (e.type === "mazeJelly") {
      // Holds its place in the maze wall.
    } else if (e.type === "pet" || e.type === "anchor") {
      // Homes in on the diver so it can't be dodged.
      const dx = r.x - e.x;
      e.x += Math.sign(dx) * Math.min(Math.abs(dx), 1100 * dt);
      if (e.y < 380) e.y = 380;
    } else if (e.type === "boltLight") {
      e.y += e.vy * dt;
      e.x += e.vx * dt;
    } else {
      e.y += Math.sin(e.t * 2) * 15 * dt;
    }
    const dist = Math.hypot(e.x - r.x, e.y - 380);
    if (e.type === "pet" && !e.spotted && e.y < H - 80) {
      e.spotted = true;
      if (!r.seenAnimals) r.seenAnimals = {};
      if (!r.seenAnimals.anglerfish) {
        r.seenAnimals.anglerfish = true;
        (r.factQueue = r.factQueue || []).push("anglerfish");
      }
    }
    if (
      e.type === "friendly" &&
      ANIMALS[e.species] &&
      !e.spotted &&
      e.y < H - 80 &&
      e.y > 0 &&
      (e._fade ?? 1) > 0.3
    ) {
      e.spotted = true;
      if (!r.seenAnimals) r.seenAnimals = {};
      if (!r.seenAnimals[e.species]) {
        r.seenAnimals[e.species] = true;
        (r.factQueue = r.factQueue || []).push(e.species);
      }
    }
    if (e.type === "friendly") {
      e.cautious = !e.panicked && dist < e.rad + 230;
      if (!e.panicked && dist < e.rad + 92) {
        e.panicked = true;
        e.fleeDir = e.dir;
        e.panicFlash = 0.55;
        const gained = Math.round(disturb(20));
        burst(e.x, e.y, "150,240,255", 22, 300);
        pop(e.x, e.y - 36, `+${gained} disturbance`, "#b9ecff");
      }
    } else if (dist < e.rad + 32) {
      collide(e);
    } else if (["jelly", "angler", "eel"].includes(e.type) && dist < e.rad + 130) {
      disturb((4 + run.dist * 0.04) * dt);
    }
  }
  entities = entities.filter(
    (e) => !e.dead && e.y > -300 && e.y < H + 500 && e.x > -400 && e.x < W + 400,
  );
}

function collide(e) {
  const r = run;
  if (e.type === "air") {
    e.dead = true;
    r.air = Math.min(r.maxAir, r.air + 22);
    burst(e.x, e.y, "200,240,255", 12);
    pop(e.x, e.y - 30, "+22 air");
  } else if (e.type === "pet") {
    e.dead = true;
    r.pet = { x: e.x, y: e.y, angle: Math.atan2(e.y - 380, e.x - r.x) };
    meta.anglerUnlocked = true;
    saveMeta();
    burst(e.x, e.y, "255,190,100", 32, 330);
    burst(e.x, e.y, "120,235,255", 24, 270);
    shake = 0.25;
    pop(e.x, e.y - 40, "The anglerfish bonds with you! Your lights awaken", "#ffe2a0");
    playVoice("picked_anglerfish");
    playSfx("dash");
  } else if (e.type === "anchor") {
    e.dead = true;
    r.sink *= 1.6;
    burst(e.x, e.y, "200,210,225", 26, 300);
    shake = 0.3;
    pop(e.x, e.y - 40, "You grab an old anchor \u2014 sinking much faster!", "#dfe8f0");
    playVoice("weight_upgrade");
  } else if (e.type === "pearl") {
    e.dead = true;
    burst(e.x, e.y, "255,230,160", 24, 300);
    openChoice();
  } else if (e.darkRock) {
    // Dark minigame: a crash halves your current air (brief grace so one row can't hit twice).
    e.dead = true;
    if (r.inv > 0) return;
    burst(e.x, e.y, "120,130,150", 24);
    flash = 0.5;
    shake = 0.5;
    playSfx("hit");
    playVoice("failed_instruction");
    const lost = Math.round(r.air / 2);
    r.air -= lost;
    r.inv = 1.2;
    pop(e.x, e.y - 40, `-${lost} air`, "#ff9a9a");
  } else if (e.type === "mazeJelly") {
    // Mini game failure ends the dive.
    e.dead = true;
    burst(e.x, e.y, e.darkRock ? "120,130,150" : "220,180,255", 24);
    flash = 0.6;
    shake = 0.6;
    playSfx("hit");
    if (e.darkRock) playVoice("failed_instruction");
    die(e.darkRock ? "crashed into a rock in the dark" : "got stung by the comb jelly swarm");
  } else if (r.inv <= 0) {
    e.dead = true;
    burst(e.x, e.y, e.type === "rock" ? "120,130,150" : "255,140,220", 18);
    if (e.type !== "rock" && e.type !== "boltLight") {
      disturb(18);
    }
    const seen = (e._fade ?? 1) > 0.5 && !e.darkRock;
    damage(
      60,
      "was struck by " +
        (e.type === "rock"
          ? "a falling rock"
          : "an angry " + (e.type === "boltLight" ? "lantern queen" : e.type)),
      seen,
    );
  }
}

function updateBoss(dt) {
  const b = run.boss;
  b.t -= dt;
  b.x += (run.x - b.x) * 0.6 * dt;
  b.shotT -= dt;
  if (b.shotT <= 0) {
    const fury = 1 - b.t / b.max;
    b.shotT = 0.9 - fury * 0.5;
    const n = 3 + Math.floor(fury * 3);
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i - (n - 1) / 2) * 0.25;
      entities.push({
        type: "boltLight",
        x: b.x,
        y: 900,
        vx: Math.cos(ang) * 420,
        vy: Math.sin(ang) * 420,
        t: 0,
        rad: 18,
        size: 36,
      });
    }
  }
  if (b.t <= 0) {
    run.boss = null;
    entities = entities.filter((e) => e.type !== "boltLight");
    run.bonusXp += 100;
    run.air = run.maxAir;
    pop(W / 2, 300, "Boss survived! +100 XP", "#ffe080");
    burst(b.x, 900, "255,210,120", 40, 500);
    openChoice();
  }
}

function update(dt) {
  time += dt;
  flash = Math.max(0, flash - dt);
  shake = Math.max(0, shake - dt);
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
  for (const p of pops) {
    p.t += dt / 1.4;
  }
  pops = pops.filter((p) => p.t < 1);

  if (mode === "title" && confirmReset) {
    const overY = inRect(mouse, RESET_YES.x, RESET_YES.y, RESET_YES.w, RESET_YES.h);
    const overN = inRect(mouse, RESET_NO.x, RESET_NO.y, RESET_NO.w, RESET_NO.h);
    canvas.style.cursor = overY || overN ? "pointer" : "default";
    if (inRect(clickPos, RESET_YES.x, RESET_YES.y, RESET_YES.w, RESET_YES.h)) {
      meta = { xp: 0, best: 0, lv: {} };
      saveMeta();
      confirmReset = false;
      pop(W / 2, 300, "Progress reset", "#ff8090");
      playSfx("hit");
    } else if (hit("Escape") || inRect(clickPos, RESET_NO.x, RESET_NO.y, RESET_NO.w, RESET_NO.h)) {
      confirmReset = false;
    }
  } else if (mode === "title") {
    let anyHover = false;
    for (let i = 0; i < META_DEFS.length; i++) {
      const fx = shopFx[i];
      const r = shopRect(i);
      const over = inRect(mouse, r.x, r.y, r.w, r.h);
      anyHover = anyHover || over;
      fx.hover += ((over ? 1 : 0) - fx.hover) * Math.min(1, dt * 14);
      fx.pulse = Math.max(0, fx.pulse - dt * 1.8);
      fx.shake = Math.max(0, fx.shake - dt * 3);
      if (hit("Digit" + (i + 1)) || inRect(clickPos, r.x, r.y, r.w, r.h)) {
        const d = META_DEFS[i];
        if (lvl(d.id) < d.max && meta.xp >= metaCost(d.id)) {
          meta.xp -= metaCost(d.id);
          meta.lv[d.id] = lvl(d.id) + 1;
          saveMeta();
          fx.pulse = 1;
          const cx = r.x + r.w / 2;
          const cy = r.y + r.h / 2;
          burst(cx, cy, "255,220,120", 30, 600);
          burst(cx, cy, "120,240,255", 20, 400);
          pop(cx, r.y, `${d.name} Lv ${lvl(d.id)}!`, "#ffe08a");
          playSfx("dash");
        } else {
          fx.shake = 1;
          playSfx("hit");
        }
      }
    }
    const overReset = inRect(mouse, RESET_BTN.x, RESET_BTN.y, RESET_BTN.w, RESET_BTN.h);
    anyHover = anyHover || overReset;
    if (inRect(clickPos, RESET_BTN.x, RESET_BTN.y, RESET_BTN.w, RESET_BTN.h)) {
      confirmReset = true;
      clickPos = null;
    }
    const overDive = inRect(mouse, DIVE_BTN.x, DIVE_BTN.y, DIVE_BTN.w, DIVE_BTN.h);
    diveHover += ((overDive ? 1 : 0) - diveHover) * Math.min(1, dt * 14);
    canvas.style.cursor = anyHover || overDive ? "pointer" : "default";
    if (
      hit("Enter") ||
      hit("Space") ||
      inRect(clickPos, DIVE_BTN.x, DIVE_BTN.y, DIVE_BTN.w, DIVE_BTN.h)
    ) {
      canvas.style.cursor = "default";
      mode = "intro";
      introT = 0;
      splashed = false;
    }
  } else if (mode === "intro") {
    introT += dt;
    if (!splashed && introT >= JUMP_END) {
      splashed = true;
      playSfx("dash");
      setTimeout(() => playVoice("start_playthrough"), 1500);
      burst(introDiverX(), WATERLINE, "220,240,255", 30, 380);
      shake = 0.3;
    }
    if (introT >= INTRO_END) {
      const x = introDiverX();
      newRun();
      run.x = x;
    }
  } else if (mode === "play") {
    updatePlay(dt);
  } else if (mode === "choice") {
    const c = run.choiceFx;
    c.t += dt;
    let anyHover = false;
    for (let i = 0; i < run.choices.length; i++) {
      const r = choiceRect(i);
      const over = c.picked < 0 && inRect(mouse, r.x, r.y, r.w, r.h);
      anyHover = anyHover || over;
      c.hover[i] += ((over ? 1 : 0) - c.hover[i]) * Math.min(1, dt * 14);
      if (
        c.picked < 0 &&
        c.t > 0.35 &&
        (hit("Digit" + (i + 1)) || inRect(clickPos, r.x, r.y, r.w, r.h))
      ) {
        c.picked = i;
        const p = run.choices[i];
        p.apply(run);
        if (["tank", "patch", "lantern"].includes(p.id)) playVoice("oxygen_upgrade");
        else if (p.id === "anchor") playVoice("weight_upgrade");
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        burst(cx, cy, "255,230,140", 40, 700);
        burst(cx, cy, "140,240,255", 30, 500);
        burst(cx, cy, "255,140,230", 20, 400);
        shake = 0.45;
        playSfx("dash");
      }
    }
    canvas.style.cursor = anyHover ? "pointer" : "default";
    if (c.picked >= 0) {
      c.pt += dt;
      if (c.pt > 0.85) {
        pop(W / 2, 330, run.choices[c.picked].name + "!", "#ffe9a0");
        canvas.style.cursor = "default";
        mode = "play";
      }
    }
  } else if (mode === "challenge") {
    updateChallenge(dt);
  } else if (mode === "quiz") {
    updateQuiz(dt);
    canvas.style.cursor = "default";
  } else if (mode === "dead" || mode === "win") {
    if (hit("Enter")) {
      mode = "title";
    }
  }
  for (const k in pressed) {
    delete pressed[k];
  }
  clickPos = null;
}

// ---------- rendering ----------
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function waterColor(depth) {
  const t = depth < 200 ? (0.12 * depth) / 200 : 0.12 + 0.88 * Math.min(1, (depth - 200) / 800);
  const top = [
    Math.round(lerp(40, 4, t)),
    Math.round(lerp(130, 10, t)),
    Math.round(lerp(170, 24, t)),
  ].join(",");
  const bot = [
    Math.round(lerp(14, 1, t)),
    Math.round(lerp(60, 4, t)),
    Math.round(lerp(100, 12, t)),
  ].join(",");
  return [top, bot];
}

let wallPattern = null;
// Trench walls emerge from open sea between these depths
const WALL_FROM = 150;
const WALL_TO = 290;
function wallReveal(depth) {
  const t = Math.min(1, Math.max(0, (depth - WALL_FROM) / (WALL_TO - WALL_FROM)));
  return t * t * (3 - 2 * t);
}
function wallInset(depth) {
  return -90 + (WALL + 90) * wallReveal(depth);
}
function drawWorld() {
  const depth = run ? run.depth : 0;
  const [top, bot] = waterColor(depth);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `rgb(${top})`);
  g.addColorStop(1, `rgb(${bot})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // marine snow
  ctx.fillStyle = "rgba(220,235,255,0.35)";
  const off = run ? (run.wallOff * 2) % 1e6 : time * 60;
  for (let i = 0; i < 90; i++) {
    const x = (i * 197 + Math.sin(time * 0.5 + i) * 20) % W;
    const y = H - ((i * 331 + off * (0.5 + (i % 3) * 0.25)) % (H + 20));
    ctx.fillRect(x, y, 3, 3);
  }
}

// Trench walls: drawn fully opaque, on top of water, snow and sea life
function drawWalls() {
  const depth = run ? run.depth : 0;
  if (IMG.wall.complete && IMG.wall.naturalWidth && !wallPattern) {
    wallPattern = ctx.createPattern(IMG.wall, "repeat");
  }
  const wo = run ? run.wallOff : 0;
  const tileH = IMG.wall.naturalHeight || 1024;
  const step = 40;
  const phase = ((wo % step) + step) % step;
  for (const side of [0, 1]) {
    ctx.save();
    ctx.beginPath();
    const baseX = side === 0 ? 0 : W;
    ctx.moveTo(baseX, -step * 2);
    // Sample at world-anchored rows so the jagged edge scrolls rigidly instead of wobbling
    for (let y = -step * 2 - phase; y <= H + step * 2; y += step) {
      const wy = y + wo;
      // Use one depth for the whole wall so it never gets cut diagonally by water
      const rowDepth = depth;
      const s = wallReveal(rowDepth);
      const jag = (Math.sin(wy * 0.013 + side * 4) * 28 + Math.sin(wy * 0.05) * 10) * s;
      const inset = wallInset(rowDepth);
      ctx.lineTo(side === 0 ? inset + jag : W - inset - jag, y);
    }
    ctx.lineTo(baseX, H + step * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = "#0b1622";
    ctx.fillRect(0, 0, W, H);
    if (wallPattern) {
      const wp = wo % tileH;
      ctx.translate(0, -wp);
      ctx.fillStyle = wallPattern;
      ctx.fillRect(0, wp - 20, W, H + 40);
      ctx.translate(0, wp);
    }
    ctx.fillStyle = "rgba(0,10,25,0.45)";
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

function drawEntities() {
  for (const e of entities) {
    if (e.type === "air") {
      ctx.strokeStyle = "rgba(210,245,255,0.9)";
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(
          e.x + Math.sin(e.t * 3 + i) * 10 + (i - 1) * 16,
          e.y + i * 14,
          14 - i * 3,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
      continue;
    }
    if (e.type === "boltLight") {
      ctx.fillStyle = "rgba(255,220,120,0.95)";
      ctx.beginPath();
      ctx.arc(e.x, e.y, 16, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    if (e.type !== "friendly" && e.type !== "mazeJelly" && e.type !== "anchor") {
      drawShadow(e.x, e.y + e.size * 0.3, e.size);
    }
    if (e.type === "mazeJelly") {
      drawAnimal(
        ANIMALS.comb,
        Math.floor(e.t * ANIMALS.comb.fps),
        e.x,
        e.y,
        e.size,
        Math.sin(e.t * 1.5) * 0.08,
        false,
      );
    } else if (e.type === "anchor") {
      glow(e.x, e.y, 120, "rgba(200,220,240,0.25)");
      drawAnchor(e.x, e.y, e.size, e.t);
    } else if (e.type === "rock") {
      drawSprite(IMG.rock, e.x, e.y, e.size, e.rot);
    } else if (e.type === "jelly") {
      if (ANIMALS.comb.frames.length) {
        drawAnimal(
          ANIMALS.comb,
          Math.floor(e.t * ANIMALS.comb.fps),
          e.x,
          e.y,
          e.size * 1.15,
          Math.sin(e.t * 1.5) * 0.08,
          false,
        );
      } else {
        drawSprite(IMG.jelly, e.x, e.y, e.size * (1 + Math.sin(e.t * 3) * 0.05));
      }
    } else if (e.type === "angler") {
      drawSprite(IMG.angler, e.x, e.y, e.size, 0, e.dir > 0);
    } else if (e.type === "eel") {
      drawSprite(IMG.eel, e.x, e.y, e.size, Math.sin(e.t * 6) * 0.08, e.dir > 0);
    } else if (e.type === "pearl") {
      drawSprite(IMG.pearl, e.x, e.y, e.size * (1 + Math.sin(e.t * 4) * 0.08));
    } else if (e.type === "pet") {
      glow(e.x, e.y, 170, "rgba(255,190,100,0.32)");
      const frame = Math.floor(e.t * 9) % Math.max(1, ANGLER_SWIM_FRAMES.length);
      drawAnglerFrame(ANGLER_SWIM_FRAMES, frame, e.x, e.y, e.size * 1.08, e.size * 1.1);
    } else if (e.type === "friendly") {
      const wobble = e.panicked ? Math.sin(e.t * 45) * 0.16 : Math.sin(e.t * 2 + e.phase) * 0.025;
      const jitter = e.panicked ? Math.sin(e.t * 62) * 5 : e.cautious ? Math.sin(e.t * 18) * 2 : 0;
      const sprite = IMG[e.species];
      ctx.save();
      ctx.shadowColor = e.panicked ? "#ffd17d" : e.cautious ? "#b8eaff" : "#78e9df";
      ctx.shadowBlur = e.panicked ? 26 : e.cautious ? 18 : 10;
      const sizeNow = e.size * (e.panicked ? 1 + Math.sin(e.t * 34) * 0.08 : 1);
      const def = ANIMALS[e.species];
      if (def) {
        const heading = e.dir;
        const frame = Math.floor(e.t * def.fps * (e.panicked ? 2 : 1));
        drawAnimal(
          def,
          frame,
          e.x + jitter,
          e.y,
          sizeNow,
          wobble,
          def.faceRight ? heading < 0 : heading > 0,
        );
      } else {
        drawSprite(sprite, e.x + jitter, e.y, sizeNow, wobble, e.dir < 0);
      }
      ctx.restore();
      if (e.panicked && e.panicFlash > 0) {
        ctx.strokeStyle = `rgba(210,245,255,${e.panicFlash})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.rad + (1 - e.panicFlash / 0.55) * 45, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (e.cautious || e.panicked) {
        ctx.textAlign = "center";
        ctx.font = `800 ${e.panicked ? 36 : 28}px ${BODY}`;
        ctx.fillStyle = e.panicked ? "#ffd17d" : "#d8f5ff";
        ctx.fillText(
          e.panicked ? "!!" : "!",
          e.x,
          e.y - e.size * 0.43 - 20 + Math.sin(e.t * 8) * 4,
        );
      }
    }
  }
}

function drawPlayer() {
  const r = run;
  if (r.beast && r.beast.eat >= 0.06) {
    return; // swallowed
  }
  if (r.inv > 0 && r.dashing <= 0 && Math.floor(time * 12) % 2 === 0) {
    return;
  }
  drawShadow(r.x, 420, 110);
  const tilt = r.vx / 3000 + Math.sin(time * 2) * 0.05;
  const behind = r.pet && Math.sin(r.pet.angle) < 0;
  if (behind) {
    drawPet(r.pet);
  }
  drawSprite(IMG.diver, r.x, 380, 120, tilt, r.facing < 0);
  if (r.pet && !behind) {
    drawPet(r.pet);
  }
  // bubbles trail
  if (Math.random() < 0.15) {
    particles.push({
      x: r.x,
      y: 340,
      vx: (Math.random() - 0.5) * 30,
      vy: -120,
      life: 1,
      max: 1,
      color: "210,240,255",
      r: 3,
    });
  }
}

// Pick sheet frames by swim heading: orbit goes clockwise on screen.
const PET_GROUPS = {
  front: [0, 1, 35, 34],
  right: [3, 4, 5, 6, 7, 8],
  left: [12, 13, 14, 15, 16],
  back: [17, 18, 19],
};
function drawPet(p) {
  const vx = -Math.sin(p.angle);
  const vy = Math.cos(p.angle);
  let group;
  if (Math.abs(vx) * 1.3 > Math.abs(vy)) {
    group = vx > 0 ? PET_GROUPS.right : PET_GROUPS.left;
  } else {
    group = vy > 0 ? PET_GROUPS.front : PET_GROUPS.back;
  }
  const frame = group[Math.floor(time * 8) % group.length];
  const scale = 1 + Math.sin(p.angle) * 0.12; // nearer = slightly bigger
  const w = 72 * scale; // frames are now square 160x160 crops
  const h = 72 * scale;
  drawAnglerFrame(ANGLER_ORBIT_FRAMES, frame, p.x, p.y, w, h);
  // Remember where the bulb is this frame so the light comes from it.
  const lamp = ANGLER_LAMPS[frame];
  p.lampX = lamp ? p.x + lamp.x * w : p.x;
  p.lampY = lamp ? p.y + lamp.y * h : p.y - h * 0.3;
}

function drawBoss() {
  const b = run.boss;
  ctx.save();
  ctx.globalAlpha = 0.95;
  drawSprite(IMG.jelly, b.x, 930, 300 * (1 + Math.sin(time * 3) * 0.05), Math.sin(time * 2) * 0.08);
  ctx.restore();
}

function drawDarkness() {
  const depth = run ? run.depth : 0;
  // Clear blue to 200 m, noticeably dimmer through the Twilight Zone, pitch black at 1,000 m.
  let a;
  if (depth < 200) {
    a = (0.12 * depth) / 200;
  } else {
    const ramp = Math.min(1, (depth - 200) / 30);
    const k = Math.min(1, (depth - 200) / 800);
    a = Math.min(0.995, 0.12 + 0.2 * ramp + 0.675 * k ** 1.5);
  }
  dctx.globalCompositeOperation = "source-over";
  dctx.clearRect(0, 0, dark.width, dark.height);
  dctx.fillStyle = `rgba(0,2,8,${a})`;
  dctx.fillRect(0, 0, dark.width, dark.height);
  if (a <= 0.02) {
    return;
  }
  dctx.globalCompositeOperation = "destination-out";
  const hole = (x, y, rad, strength) => {
    const g = dctx.createRadialGradient(x / 2, y / 2, 0, x / 2, y / 2, rad / 2);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(0.55, `rgba(0,0,0,${strength * 0.6})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    dctx.fillStyle = g;
    dctx.fillRect(x / 2 - rad / 2, y / 2 - rad / 2, rad, rad);
  };
  const petBeam = (x, y) => {
    const gradient = dctx.createLinearGradient(x / 2, y / 2, x / 2, (y + 540) / 2);
    gradient.addColorStop(0, "rgba(0,0,0,0.68)");
    gradient.addColorStop(0.34, "rgba(0,0,0,0.42)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    dctx.save();
    dctx.globalAlpha = 0.9;
    dctx.shadowColor = "rgba(0,0,0,0.8)";
    dctx.shadowBlur = 38;
    dctx.fillStyle = gradient;
    dctx.beginPath();
    dctx.moveTo(x / 2 - 18, y / 2);
    dctx.lineTo(x / 2 + 18, y / 2);
    dctx.lineTo(x / 2 + 210, (y + 540) / 2);
    dctx.lineTo(x / 2 - 210, (y + 540) / 2);
    dctx.closePath();
    dctx.fill();
    dctx.restore();
  };
  if (run) {
    const L = effLight();
    hole(run.x, 380, L * (1 + Math.sin(time * 3) * 0.03), 1);
    hole(run.x + run.facing * 150, 400, L * 0.9, run.dark ? 0.15 : 0.6);
    if (run.pet) {
      const lx = run.pet.lampX ?? run.pet.x;
      const ly = run.pet.lampY ?? run.pet.y;
      petBeam(lx, ly);
      hole(lx, ly, 205, 0.78);
    }
    // Glows far from the diver's light fade out in deep water, so light matters.
    const deepK = Math.min(1, Math.max(0, (depth - 400) / 1000));
    const reach = L * 0.45;
    const baseHole = hole;
    for (const e of entities) {
      const dist = Math.hypot(e.x - run.x, e.y - 380);
      const near = Math.max(0, Math.min(1, 1 - (dist - reach) / 160));
      // Only own-light creatures keep a faint pinprick; everything else vanishes in the dark.
      const floor =
        e.type === "jelly" || e.type === "angler"
          ? 0.12
          : e.type === "boltLight" || e.type === "pet" || e.type === "anchor"
            ? 1
            : e.type === "mazeJelly"
              ? 0.75
              : 0;
      const fade = 1 - deepK * (1 - Math.max(floor, near));
      e._fade = fade;
      const hole = (x, y, rad, s) => {
        if (fade > 0.02) baseHole(x, y, rad * (0.3 + 0.7 * fade), s * fade);
      };
      if (e.type === "jelly") {
        hole(e.x, e.y, 260 + Math.sin(e.t * 2) * 30, 0.85);
      } else if (e.type === "angler") {
        hole(e.x + e.dir * 40, e.y - 50, 170, 0.8);
      } else if (e.type === "eel") {
        hole(e.x - e.dir * 90, e.y, 120, 0.6);
      } else if (e.type === "pearl") {
        hole(e.x, e.y, 220, 0.9);
      } else if (e.type === "boltLight") {
        hole(e.x, e.y, 120, 0.9);
      } else if (e.type === "mazeJelly") {
        hole(e.x, e.y, 150, 0.7);
      } else if (e.type === "anchor") {
        hole(e.x, e.y, 240, 0.9);
      } else if (e.type === "pet") {
        hole(e.x, e.y, 300 + Math.sin(e.t * 4) * 20, 1);
      } else if (e.type === "air") {
        hole(e.x, e.y, 110, 0.5);
      } else if (e.type === "rock" && !e.darkRock) {
        hole(e.x, e.y, e.size * 1.5, 0.45);
      } else if (e.type === "friendly") {
        hole(e.x, e.y, e.panicked ? 160 : 130, e.panicked ? 0.6 : 0.45);
      }
    }
    if (run.boss) {
      hole(run.boss.x, 870, 420, 0.9);
    }
  }
  for (const p of particles) {
    const pf = run
      ? Math.max(0, Math.min(1, 1 - (Math.hypot(p.x - run.x, p.y - 380) - effLight()) / 400))
      : 1;
    if (pf > 0.02) hole(p.x, p.y, 40, 0.4 * pf);
  }
  ctx.drawImage(dark, 0, 0, W, H);

  // The companion's warm cone remains visible against the cut-out darkness.
  if (run?.pet) {
    const x = run.pet.lampX ?? run.pet.x;
    const y = run.pet.lampY ?? run.pet.y;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const beam = ctx.createLinearGradient(x, y, x, y + 540);
    beam.addColorStop(0, "rgba(255,205,115,0.28)");
    beam.addColorStop(0.32, "rgba(255,185,100,0.13)");
    beam.addColorStop(1, "rgba(255,170,90,0)");
    ctx.fillStyle = beam;
    ctx.shadowColor = "rgba(255,190,100,0.35)";
    ctx.shadowBlur = 52;
    ctx.beginPath();
    ctx.moveTo(x - 18, y);
    ctx.lineTo(x + 18, y);
    ctx.lineTo(x + 210, y + 540);
    ctx.lineTo(x - 210, y + 540);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // colored glows (additive)
  if (run) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    if (run.pet) {
      glow(run.pet.lampX ?? run.pet.x, run.pet.lampY ?? run.pet.y, 60, "rgba(255,200,110,0.45)");
    }
    for (const e of entities) {
      ctx.globalAlpha = Math.max(0, Math.min(1, e._fade ?? 1));
      if (e.type === "jelly") {
        glow(e.x, e.y, 140, `rgba(${e.hue},0.18)`);
      } else if (e.type === "angler") {
        glow(e.x + e.dir * 40, e.y - 50, 70, "rgba(255,190,80,0.35)");
      } else if (e.type === "pearl") {
        glow(e.x, e.y, 110, "rgba(255,230,170,0.3)");
      } else if (e.type === "pet") {
        glow(e.x, e.y, 150, "rgba(255,195,105,0.4)");
      } else if (e.type === "friendly") {
        const tint = e.panicked
          ? "255,210,130"
          : e.species === "squid"
            ? "150,160,255"
            : "100,235,210";
        glow(e.x, e.y, e.panicked ? 125 : 80, `rgba(${tint},${e.panicked ? 0.28 : 0.12})`);
      }
    }
    ctx.restore();
  }
}
function glow(x, y, rad, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
}

function drawParticles() {
  for (const p of particles) {
    ctx.fillStyle = `rgba(${p.color},${p.life / p.max})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = "center";
  for (const p of pops) {
    const e = 1 - (1 - p.t) ** 3;
    ctx.globalAlpha = 1 - p.t;
    ctx.font = `44px ${DISPLAY}`;
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y - e * 90);
    ctx.globalAlpha = 1;
  }
}

function panel(x, y, w, h) {
  ctx.fillStyle = "rgba(4,14,30,0.78)";
  ctx.strokeStyle = "rgba(110,230,255,0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.fill();
  ctx.stroke();
}
function bar(x, y, w, h, frac, color, label) {
  const amount = Math.max(0, Math.min(1, frac));
  ctx.fillStyle = "rgba(1,8,17,0.48)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  if (amount > 0) {
    const parentAlpha = ctx.globalAlpha;
    ctx.fillStyle = color;
    ctx.globalAlpha = parentAlpha * 0.78;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(2, w * amount), h, h / 2);
    ctx.fill();
    ctx.globalAlpha = parentAlpha;
  }
  ctx.fillStyle = "rgba(236,248,255,0.82)";
  ctx.font = `800 13px ${BODY}`;
  ctx.textAlign = "left";
  ctx.fillText(label, x + 8, y + h - 3);
}

function drawHud() {
  const r = run;
  // Quiet, floating readout: no enclosing panel or bright border.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.8)";
  ctx.shadowBlur = 5;
  ctx.fillStyle = "rgba(220,244,252,0.88)";
  ctx.textAlign = "left";
  ctx.font = `48px ${DISPLAY}`;
  ctx.fillText(Math.floor(r.depth) + " m", 46, 76);
  ctx.restore();
  bar(48, 91, 310, 18, r.air / r.maxAir, r.air < 25 ? "#ff7070" : "#63c7df", "AIR");
  bar(
    48,
    117,
    310,
    18,
    r.dist / 100,
    r.dist > 70 ? "#d95969" : "#9b76bd",
    r.beast ? "DISTURBANCE · AWAKE" : "DISTURBANCE",
  );

  // Fine, low-contrast depth guide on the far edge.
  const gaugeX = W - 42;
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(gaugeX, 140, 6, 800);
  ctx.fillStyle = "rgba(120,220,235,0.74)";
  ctx.fillRect(gaugeX - 2, 140 + 800 * (r.depth / BOTTOM) - 3, 10, 6);
  ctx.font = `800 14px ${BODY}`;
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(170,205,216,0.58)";
  ctx.fillText("0", gaugeX - 8, 146);
  ctx.fillText("10,935 m", gaugeX - 8, 944);
  for (const c of CHALLENGES) {
    ctx.fillStyle = "rgba(255,208,112,0.65)";
    ctx.fillRect(gaugeX - 3, 140 + 800 * (c.d / BOTTOM), 12, 2);
  }

  // Small text and hairline cooldown instead of a glowing dash badge.
  const cd = Math.max(0, r.dashT / r.dashCd);
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(213,236,242,0.72)";
  ctx.font = `800 15px ${BODY}`;
  ctx.fillText(cd > 0 ? `DASH ${r.dashT.toFixed(1)}s` : "DASH · SPACE READY", 48, 164);
  ctx.fillStyle = "rgba(2,8,16,0.4)";
  ctx.fillRect(48, 173, 150, 3);
  ctx.fillStyle = cd > 0 ? "rgba(115,160,172,0.68)" : "rgba(105,205,205,0.72)";
  ctx.fillRect(48, 173, 150 * (1 - cd), 3);

  // Where we are: zone + next landmark, always on the left.
  const zone = zoneAt(r.depth);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.8)";
  ctx.shadowBlur = 5;
  ctx.fillStyle = "rgba(200,236,248,0.9)";
  ctx.font = `30px ${DISPLAY}`;
  ctx.fillText(zone.name, 46, 222);
  const next = MILESTONES[r.msIndex];
  const nextEvent =
    !r.darkDone && r.depth < DARK_GAME_DEPTH
      ? { d: DARK_GAME_DEPTH, t: "Darkness trial" }
      : !r.mazeDone && r.depth < MAZE_DEPTH
        ? { d: MAZE_DEPTH, t: "Comb jelly swarm" }
        : null;
  ctx.font = `600 18px ${BODY}`;
  ctx.fillStyle = "rgba(170,210,225,0.78)";
  let ly = 250;
  if (next) {
    ctx.fillText(
      `Next: ${next.title} \u00b7 ${next.label || next.d.toLocaleString() + " m"}`,
      48,
      ly,
    );
    ly += 24;
  }
  if (nextEvent && (!next || nextEvent.d < next.d)) {
    ctx.fillText(`Ahead: ${nextEvent.t} \u00b7 ${nextEvent.d.toLocaleString()} m`, 48, ly);
  }
  ctx.restore();

  if (r.boss) {
    panel(W / 2 - 300, 30, 600, 90);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd070";
    ctx.font = `40px ${DISPLAY}`;
    ctx.fillText(`${r.boss.title} — survive ${Math.ceil(r.boss.t)}s`, W / 2, 90);
  }
  if (r.depth < 150 && !r.narration) {
    ctx.textAlign = "center";
    ctx.font = `800 28px ${BODY}`;
    ctx.fillStyle = "rgba(230,250,255,0.85)";
    ctx.fillText(
      "A/D or ←/→ to steer · Space/Shift to dash · grab bubbles for air, pearls for power",
      W / 2,
      H - 60,
    );
  }
  drawAnimalFact(r);
  if (r.beast) {
    drawBeastCam();
  }
}

function wrapLines(text, maxW) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawAnimalFact(r) {
  if (!r.fact && r.factQueue && r.factQueue.length) {
    r.fact = { id: r.factQueue.shift(), t0: time };
  }
  if (!r.fact) return;
  const age = time - r.fact.t0;
  const dur = 7;
  if (age > dur) {
    r.fact = null;
    return;
  }
  const def = ANIMALS[r.fact.id] || {
    fact: "This is an Anglerfish. It wants to be your friend.",
    frames: ANGLER_SWIM_FRAMES.length
      ? ANGLER_SWIM_FRAMES
      : IMG.angler.naturalWidth
        ? [IMG.angler]
        : [],
  };
  const a = Math.min(1, age / 0.4, (dur - age) / 0.5);
  const S = 1.5;
  const pw = 560,
    ph = 180;
  const px = (W - 70) / S - pw,
    py = 24 / S;
  ctx.save();
  ctx.scale(S, S);
  ctx.globalAlpha = Math.max(0, a);
  ctx.fillStyle = "rgba(4,14,26,0.78)";
  ctx.strokeStyle = "rgba(140,220,240,0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 16);
  ctx.fill();
  ctx.stroke();
  const f = def.frames[0];
  if (f) {
    const box = 150;
    const s = Math.min(box / f.width, box / f.height);
    ctx.drawImage(
      f,
      px + 16 + (box - f.width * s) / 2,
      py + 15 + (box - f.height * s) / 2,
      f.width * s,
      f.height * s,
    );
  }
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd98a";
  ctx.font = `800 16px ${BODY}`;
  ctx.fillText("NEW SIGHTING", px + 184, py + 34);
  ctx.fillStyle = "rgba(230,248,255,0.95)";
  ctx.font = `600 20px ${BODY}`;
  const lines = wrapLines(def.fact, pw - 204);
  lines.forEach((l, i) => ctx.fillText(l, px + 184, py + 64 + i * 26));
  ctx.restore();
}

function drawBeastWorld() {
  const r = run;
  const b = r && r.beast;
  if (!b || mode !== "play") {
    return;
  }
  let size = 760;
  let bx = r.x;
  let by;
  if (b.eat >= 0) {
    // instant violent snap: overshoot past the diver, jitter, swell toward the camera
    const e = b.eat;
    by = 380 + 60 - Math.min(1, e / 0.08) * 220 + (Math.random() - 0.5) * 40;
    bx += (Math.random() - 0.5) * 40;
    size = 760 + Math.min(1, e / 0.1) * 700;
    ctx.fillStyle = `rgba(120,0,0,${Math.min(0.6, e * 1.5)})`;
    ctx.fillRect(0, 0, W, H);
  } else {
    by = 380 + b.gap * PX + 260;
    if (by > H + 500) {
      return;
    }
    bx = r.x + Math.sin(time * 0.8) * 40;
  }
  by += Math.sin(time * 2) * 6;
  glow(bx, by - 200, 420, "rgba(255,30,40,0.35)");
  drawSprite(IMG.beast, bx, by, size);
}

function drawBeastCam() {
  const b = run.beast;
  const x = W - 520;
  const y = 40;
  const w = 420;
  const h = 260;
  const prog = 1 - b.gap / b.gap0;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.clip();
  ctx.fillStyle = "#020005";
  ctx.fillRect(x, y, w, h);
  // zoomed-out view: trench walls scroll down past the climbing beast
  const wallW = 90;
  const tile = 120;
  const sc = (b.camScroll * 1.5) % tile;
  const wallOk = IMG.wall.complete && IMG.wall.naturalWidth;
  for (let ty = -tile; ty < h + tile; ty += tile) {
    const yy = y + ty + sc;
    if (wallOk) {
      ctx.drawImage(IMG.wall, x, yy, wallW, tile);
      ctx.save();
      ctx.translate(x + w, yy);
      ctx.scale(-1, 1);
      ctx.drawImage(IMG.wall, 0, 0, wallW, tile);
      ctx.restore();
    } else {
      ctx.fillStyle = "#2a1820";
      ctx.fillRect(x, yy, wallW, tile - 6);
      ctx.fillRect(x + w - wallW, yy, wallW, tile - 6);
    }
  }
  // speed lines in the water
  ctx.fillStyle = "rgba(255,200,210,0.25)";
  const ls = b.camScroll * 4;
  for (let i = 0; i < 18; i++) {
    const lx = x + wallW + 10 + ((i * 53) % (w - wallW * 2 - 20));
    const ly = y + ((i * 71 + ls) % (h + 80)) - 40;
    ctx.fillRect(lx, ly, 2, 26);
  }
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x, y, w, h);
  const by = y + h * 0.58 + Math.sin(time * 6) * 3;
  ctx.globalAlpha = 0.75 + prog * 0.25;
  drawSprite(IMG.beast, x + w / 2, by, 140 + prog * 30);
  ctx.globalAlpha = 1;
  glow(x + w / 2, by, 200, `rgba(255,30,40,${0.15 + prog * 0.25})`);
  ctx.fillStyle = "#ff9aa4";
  ctx.font = `800 18px ${BODY}`;
  ctx.textAlign = "right";
  ctx.fillText(
    `${Math.round(run.depth + b.gap)} m · ${Math.round(b.gap)} m below you`,
    x + w - 14,
    y + h - 14,
  );
  // scanlines
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let i = 0; i < h; i += 4) {
    ctx.fillRect(x, y + i, w, 1);
  }
  ctx.restore();
  ctx.strokeStyle = Math.floor(time * 3) % 2 ? "#ff3040" : "#801020";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.stroke();
  ctx.fillStyle = "#ff6070";
  ctx.font = `800 20px ${BODY}`;
  ctx.textAlign = "left";
  ctx.fillText("● CAM 2 — TRENCH FLOOR", x + 14, y + 30);
  ctx.textAlign = "right";
  ctx.font = `36px ${DISPLAY}`;
}

function drawNarration() {
  const n = run.narration;
  const age = 7 - n.t;
  const ease = Math.min(1, age / 0.8, n.t / 0.8);
  const bh = 170 * (1 - (1 - Math.max(0, ease)) ** 3);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, bh);
  ctx.fillRect(0, H - bh, W, bh);
  ctx.globalAlpha = Math.max(0, ease);
  ctx.textAlign = "center";
  ctx.fillStyle = "#d8f4ff";
  ctx.font = `64px ${DISPLAY}`;
  ctx.fillText(n.m.title + " · " + (n.m.label || n.m.d.toLocaleString() + " m"), W / 2, bh - 60);
  ctx.font = `800 34px ${BODY}`;
  ctx.fillStyle = "#9cc8dc";
  n.m.facts.forEach((f, i) => ctx.fillText(f, W / 2, H - bh + 80 + i * 45));
  ctx.globalAlpha = 1;
}

function drawChoice() {
  const c = run.choiceFx;
  const out = c.picked >= 0 ? clamp01((c.pt - 0.35) / 0.5) : 0;
  const inA = clamp01(c.t * 4) * (1 - out);
  ctx.fillStyle = `rgba(0,0,10,${0.7 * inA})`;
  ctx.fillRect(0, 0, W, H);

  // rotating god-rays
  ctx.save();
  ctx.translate(W / 2, 530);
  ctx.rotate(time * 0.25);
  ctx.globalCompositeOperation = "lighter";
  for (let k = 0; k < 14; k++) {
    ctx.rotate((Math.PI * 2) / 14);
    const g = ctx.createLinearGradient(0, 0, 900, 0);
    g.addColorStop(0, `rgba(255,220,140,${0.12 * inA})`);
    g.addColorStop(1, "rgba(255,220,140,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(900, -70);
    ctx.lineTo(900, 70);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // title pop
  const tp = easeOutBack(clamp01(c.t / 0.45));
  ctx.save();
  ctx.globalAlpha = inA;
  ctx.translate(W / 2, 230);
  ctx.scale(tp, tp);
  ctx.textAlign = "center";
  ctx.shadowColor = "#ffcf6a";
  ctx.shadowBlur = 30;
  ctx.fillStyle = "#ffe9a0";
  ctx.font = `68px ${DISPLAY}`;
  ctx.fillText("A Pearl of the Deep", 0, 0);
  ctx.shadowBlur = 0;
  ctx.font = `800 26px ${BODY}`;
  ctx.fillStyle = "#cde";
  ctx.fillText("Choose a gift", 0, 48);
  ctx.restore();

  run.choices.forEach((p, i) => {
    const r = choiceRect(i);
    const h = c.hover[i];
    const appear = clamp01((c.t - 0.08 - i * 0.1) / 0.45);
    if (appear <= 0) {
      return;
    }
    const titanic = TITANIC_POWERS.includes(p);
    let s = easeOutBack(appear) * (1 + h * 0.07);
    let dy = (1 - appear) * 260 - h * 18 + Math.sin(time * 2.4 + i) * 6;
    let rot = (1 - appear) * (i - 1) * 0.3 + Math.sin(time * 1.7 + i * 2) * 0.012;
    let a = appear;
    if (c.picked >= 0) {
      if (i === c.picked) {
        const k = c.pt;
        s *= 1 + Math.sin((Math.min(1, k / 0.35) * Math.PI) / 2) * 0.18 + out * 0.4;
        a = 1 - out;
        rot = 0;
      } else {
        const k = clamp01(c.pt / 0.6);
        dy += k * k * 900;
        rot += (i < c.picked ? -1 : 1) * k * 0.6;
        a = 1 - k;
      }
    }
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2 + dy);
    ctx.rotate(rot);
    ctx.scale(s, s);
    const x = -r.w / 2;
    const y = -r.h / 2;
    const accent = titanic ? "255,200,90" : "120,230,255";
    ctx.shadowColor = `rgb(${accent})`;
    ctx.shadowBlur = 25 + h * 45 + (i === c.picked ? 80 : 0);
    const g = ctx.createLinearGradient(x, y, x, y + r.h);
    g.addColorStop(0, titanic ? "rgba(60,40,12,0.95)" : "rgba(14,44,70,0.95)");
    g.addColorStop(1, "rgba(3,8,20,0.97)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, r.w, r.h, 28);
    ctx.fill();
    ctx.shadowBlur = 0;
    // shimmering border
    const shim = safeGradientOffset((time * 0.7 + i * 0.3) % 1);
    const bg = ctx.createLinearGradient(x, y, x + r.w, y + r.h);
    bg.addColorStop(0, `rgba(${accent},0.45)`);
    bg.addColorStop(safeGradientOffset(shim - 0.12), `rgba(${accent},0.45)`);
    bg.addColorStop(safeGradientOffset(shim), "rgba(255,255,255,0.95)");
    bg.addColorStop(safeGradientOffset(shim + 0.12), `rgba(${accent},0.45)`);
    bg.addColorStop(1, `rgba(${accent},0.45)`);
    ctx.strokeStyle = bg;
    ctx.lineWidth = 4 + h * 2;
    ctx.stroke();
    // icon with halo
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    glow(0, y + 105, 90 + h * 25, `rgba(${accent},0.35)`);
    ctx.restore();
    drawSprite(
      IMG.pearl,
      0,
      y + 105 + Math.sin(time * 3 + i) * 5,
      110 + h * 14,
      Math.sin(time * 2 + i) * 0.08,
    );
    // sparkles
    for (let k = 0; k < 5; k++) {
      const ph = (time * 0.8 + k * 0.2 + i * 0.13) % 1;
      const sx = Math.sin(k * 7.3 + i) * 150;
      const sy = y + r.h - ph * r.h;
      ctx.fillStyle = `rgba(255,255,255,${Math.sin(ph * Math.PI) * 0.7})`;
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
    ctx.textAlign = "center";
    if (titanic) {
      ctx.font = `800 18px ${BODY}`;
      ctx.fillStyle = "#ffd070";
      ctx.fillText("✦ TITANIC RELIC ✦", 0, y + 190);
    }
    ctx.fillStyle = titanic ? "#ffe2a0" : "#eafcff";
    ctx.font = `36px ${DISPLAY}`;
    wrapText(p.name, 0, y + 235, r.w - 40, 40);
    ctx.font = `800 24px ${BODY}`;
    ctx.fillStyle = "#a8cfe0";
    wrapText(p.desc, 0, y + 300, r.w - 60, 32);
    ctx.font = `800 20px ${BODY}`;
    ctx.fillStyle = `rgba(${accent},${0.5 + h * 0.5})`;
    ctx.fillText(h > 0.5 ? "CLICK TO TAKE" : `[${i + 1}]`, 0, y + r.h - 22);
    ctx.restore();
  });
}

function wrapText(text, x, y, maxW, lh) {
  const words = text.split(" ");
  let line = "";
  for (const w of words) {
    const test = line + w + " ";
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y);
      line = w + " ";
      y += lh;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, y);
}

const ARROWS = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
function drawChallenge() {
  const ch = run.challenge;
  ctx.fillStyle = "rgba(0,0,10,0.65)";
  ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 560, 240, 1120, 560);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd070";
  ctx.font = `68px ${DISPLAY}`;
  ctx.fillText(ch.def.title, W / 2, 330);
  ctx.font = `800 26px ${BODY}`;
  ctx.fillStyle = ch.t < 3 ? "#ff7080" : "#9cd";
  ctx.fillText(`Time: ${Math.ceil(ch.t)}s   ·   failure costs 40 air`, W / 2, 380);
  if (ch.riddle) {
    ctx.fillStyle = "#e8f8ff";
    ctx.font = `800 34px ${BODY}`;
    wrapText(ch.riddle.q, W / 2, 460, 980, 44);
    ch.riddle.a.forEach((a, i) => {
      ctx.fillStyle = "#6ef";
      ctx.fillText(`[${i + 1}]  ${a}`, W / 2, 590 + i * 60);
    });
  } else {
    ctx.fillStyle = "#e8f8ff";
    ctx.font = `800 30px ${BODY}`;
    ctx.fillText("Tentacles grip you! Press the arrows in order:", W / 2, 460);
    ch.seq.forEach((k, i) => {
      const x = W / 2 - 250 + i * 100;
      ctx.fillStyle = i < ch.pos ? "#4f8" : i === ch.pos ? "#ffd070" : "#567";
      ctx.font = `80px ${DISPLAY}`;
      ctx.fillText(ARROWS[k], x, 600);
    });
  }
}

// ---------- surface / intro scene ----------
const WATERLINE = 470;
const BOAT_X = W / 2 + 330;
const BOAT_W = 760;
const JUMP_START = 0.45;
const JUMP_END = 1.35;
const INTRO_END = 3.0;
const CAM_END = 600;
const IDLE_FRAMES = [
  { x: 0, y: 0, w: 342, h: 588 },
  { x: 346, y: 0, w: 273, h: 593 },
  { x: 623, y: 0, w: 314, h: 597 },
  { x: 0, y: 601, w: 384, h: 581 },
];
let introT = 0;
let splashed = false;

function boatBob() {
  return Math.sin(time * 1.2) * 6;
}
function deckPos() {
  const bh = (BOAT_W * 627) / 1251;
  const top = WATERLINE - 0.82 * bh + boatBob();
  return { x: BOAT_X - BOAT_W / 2 + 0.33 * BOAT_W, y: top + 0.74 * bh };
}
function introDiverX() {
  const d = deckPos();
  const t = Math.min(1, Math.max(0, (introT - JUMP_START) / (JUMP_END - JUMP_START)));
  return d.x - 260 * t;
}

function drawSurface(camY) {
  ctx.save();
  ctx.translate(0, -camY);
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, WATERLINE);
  sky.addColorStop(0, "#060c18");
  sky.addColorStop(1, "#2c4560");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, WATERLINE);
  // underwater
  const [top, bot] = waterColor(0);
  const g = ctx.createLinearGradient(0, WATERLINE, 0, CAM_END + H);
  g.addColorStop(0, `rgb(${top})`);
  g.addColorStop(1, `rgb(${bot})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, WATERLINE, W, CAM_END + H);
  // boat
  const bh = (BOAT_W * 627) / 1251;
  const btop = WATERLINE - 0.82 * bh + boatBob();
  if (IMG.boat.complete && IMG.boat.naturalWidth) {
    ctx.save();
    ctx.translate(BOAT_X, btop + bh / 2);
    ctx.rotate(Math.sin(time * 0.9) * 0.015);
    ctx.drawImage(IMG.boat, -BOAT_W / 2, -bh / 2, BOAT_W, bh);
    ctx.restore();
  }
  // diver
  const d = deckPos();
  const DH = 190;
  if (mode === "title" || introT < JUMP_START) {
    const crouch = mode === "intro" ? Math.sin((introT / JUMP_START) * Math.PI) * 0.12 : 0;
    const f = IDLE_FRAMES[mode === "title" ? Math.floor(time * 0.5) % 4 : 1];
    if (IMG.diverIdle.complete && IMG.diverIdle.naturalWidth) {
      const dw = (DH * f.w) / f.h;
      const dh = DH * (1 - crouch);
      ctx.drawImage(IMG.diverIdle, f.x, f.y, f.w, f.h, d.x - dw / 2, d.y - dh, dw, dh);
    }
  } else if (introT < JUMP_END) {
    const t = (introT - JUMP_START) / (JUMP_END - JUMP_START);
    const x = introDiverX();
    const y = d.y - DH / 2 - Math.sin(t * Math.PI) * 170 + t * (WATERLINE + 60 - d.y);
    drawSprite(IMG.diver, x, y, 140, -0.4 - t * 1.6, true);
  } else {
    const t = Math.min(1, (introT - JUMP_END) / (INTRO_END - JUMP_END));
    const y = lerp(WATERLINE + 60, 380 + CAM_END, t);
    drawSprite(IMG.diver, introDiverX(), y, 120, Math.sin(time * 2) * 0.05);
  }
  // waves over the hull
  ctx.fillStyle = "rgba(40,110,150,0.55)";
  ctx.beginPath();
  ctx.moveTo(0, WATERLINE + 40);
  for (let x = 0; x <= W; x += 20) {
    ctx.lineTo(x, WATERLINE + Math.sin(x * 0.012 + time * 1.5) * 6 + Math.sin(x * 0.03 - time) * 3);
  }
  ctx.lineTo(W, WATERLINE + 40);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawIntro() {
  const t = Math.min(1, Math.max(0, (introT - JUMP_END) / (INTRO_END - JUMP_END)));
  const e = t * t * (3 - 2 * t);
  drawSurface(e * CAM_END);
  const a = Math.max(0, 1 - introT / 0.5);
  if (a > 0) {
    ctx.globalAlpha = a;
    drawTitleUI();
    ctx.globalAlpha = 1;
  }
}

function drawTitle() {
  drawSurface(0);
  drawTitleUI();
}

function drawTitleUI() {
  ctx.textAlign = "left";
  ctx.fillStyle = "#bff6ff";
  ctx.font = `110px ${DISPLAY}`;
  ctx.fillText("Abyssal Descent", 110, 190);
  ctx.font = `800 28px ${BODY}`;
  ctx.fillStyle = "#9cc8dc";
  ctx.fillText("Reach the floor of the Mariana Trench — 10,935 m.", 115, 250);
  ctx.fillText(`Best: ${meta.best} m   ·   XP: ${meta.xp}`, 115, 295);
  ctx.font = `800 23px ${BODY}`;
  ctx.fillStyle = meta.anglerUnlocked ? "#ffd995" : "#a8cfe0";
  ctx.fillText(
    meta.anglerUnlocked
      ? "Anglerfish companion · unlocked"
      : "First dive: befriend an anglerfish in the Midnight Zone",
    115,
    340,
  );
  ctx.font = `italic 600 27px ${BODY}`;
  ctx.fillStyle = "#e6dcff";
  ctx.fillText(
    "\u201cA mysterious voice has been haunting my dreams. It has been calling me",
    115,
    410,
  );
  ctx.fillText("to the bottom of the Mariana Trench to save our world.\u201d", 115, 448);

  META_DEFS.forEach((d, i) => {
    const fx = shopFx[i];
    const r = shopRect(i);
    const lv = lvl(d.id);
    const maxed = lv >= d.max;
    const afford = !maxed && meta.xp >= metaCost(d.id);
    const pulse = fx.pulse;
    const s = 1 + fx.hover * 0.05 + Math.sin(pulse * Math.PI) * 0.12;
    const sx = Math.sin(time * 70) * fx.shake * 12;
    ctx.save();
    ctx.translate(
      r.x + r.w / 2 + sx,
      r.y + r.h / 2 - fx.hover * 8 + (afford ? Math.sin(time * 3 + i) * 2 : 0),
    );
    ctx.scale(s, s);
    ctx.rotate(Math.sin(pulse * Math.PI * 3) * 0.04 * pulse);
    const x = -r.w / 2;
    const y = -r.h / 2;
    // glow
    ctx.shadowColor = pulse > 0 ? "#ffd070" : afford ? "#ffcf6a" : "#3cf";
    ctx.shadowBlur =
      10 + fx.hover * 30 + pulse * 60 + (afford ? 8 + Math.sin(time * 4 + i) * 6 : 0);
    const g = ctx.createLinearGradient(x, y, x, y + r.h);
    g.addColorStop(0, `rgba(${12 + pulse * 80},${34 + pulse * 60},${60 + fx.hover * 20},0.92)`);
    g.addColorStop(1, "rgba(3,10,24,0.92)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, r.w, r.h, 22);
    ctx.fill();
    ctx.shadowBlur = 0;
    // shimmering border
    const shim = safeGradientOffset((time * 0.6 + i * 0.17) % 1);
    const bg = ctx.createLinearGradient(x, y, x + r.w, y + r.h);
    const edge = afford ? "255,210,110" : "110,230,255";
    bg.addColorStop(0, `rgba(${edge},0.35)`);
    bg.addColorStop(safeGradientOffset(shim - 0.1), `rgba(${edge},0.35)`);
    bg.addColorStop(safeGradientOffset(shim), `rgba(255,255,255,${0.6 + fx.hover * 0.4})`);
    bg.addColorStop(safeGradientOffset(shim + 0.1), `rgba(${edge},0.35)`);
    bg.addColorStop(1, `rgba(${edge},0.35)`);
    ctx.strokeStyle = bg;
    ctx.lineWidth = 3 + fx.hover * 2;
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillStyle = "#6ef";
    ctx.font = `36px ${DISPLAY}`;
    ctx.fillText(d.name, x + 22, y + 50);
    ctx.textAlign = "right";
    ctx.font = `800 20px ${BODY}`;
    ctx.fillStyle = "rgba(160,220,240,0.6)";
    ctx.fillText(`[${i + 1}]`, x + r.w - 18, y + 44);
    ctx.textAlign = "left";
    ctx.font = `800 22px ${BODY}`;
    ctx.fillStyle = "#a8cfe0";
    ctx.fillText(d.desc, x + 22, y + 86);
    // level pips
    for (let k = 0; k < d.max; k++) {
      const filled = k < lv;
      const justGot = k === lv - 1 && pulse > 0;
      ctx.fillStyle = filled ? (justGot ? "#fff" : "#ffd070") : "rgba(255,255,255,0.15)";
      ctx.beginPath();
      ctx.arc(x + 32 + k * 30, y + 128, filled ? 9 + (justGot ? pulse * 8 : 0) : 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.textAlign = "right";
    ctx.font = `800 22px ${BODY}`;
    ctx.fillStyle = maxed ? "#4f8" : afford ? "#ffd070" : "#678";
    ctx.fillText(maxed ? "MAXED" : `${metaCost(d.id)} XP`, x + r.w - 20, y + 136);
    ctx.restore();
  });

  // dive button
  const b = DIVE_BTN;
  const s = 1 + diveHover * 0.06 + Math.sin(time * 3) * 0.02;
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  ctx.scale(s, s);
  ctx.shadowColor = "#6ef";
  ctx.shadowBlur = 20 + diveHover * 30 + Math.sin(time * 3) * 8;
  const bgr = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
  bgr.addColorStop(0, diveHover > 0.5 ? "#2a8fb0" : "#1a5a78");
  bgr.addColorStop(1, "#082436");
  ctx.fillStyle = bgr;
  ctx.beginPath();
  ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, 50);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(190,250,255,0.8)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#eaffff";
  ctx.font = `50px ${DISPLAY}`;
  ctx.fillText("DIVE", 0, 18);
  ctx.restore();

  // reset progress button
  const rb = RESET_BTN;
  const overR = inRect(mouse, rb.x, rb.y, rb.w, rb.h);
  ctx.fillStyle = overR ? "rgba(120,20,35,0.9)" : "rgba(40,10,18,0.75)";
  ctx.strokeStyle = "#ff8090";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(rb.x, rb.y, rb.w, rb.h, 28);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffd0d6";
  ctx.font = `800 22px ${BODY}`;
  ctx.textAlign = "center";
  ctx.fillText("RESET PROGRESS", rb.x + rb.w / 2, rb.y + 36);

  if (confirmReset) {
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#1a0a12";
    ctx.strokeStyle = "#ff8090";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(W / 2 - 400, 360, 800, 360, 24);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `800 40px ${BODY}`;
    ctx.fillText("Reset all progress?", W / 2, 450);
    ctx.font = `600 24px ${BODY}`;
    ctx.fillStyle = "#ffc0c8";
    ctx.fillText("All XP, upgrades and records will be permanently deleted.", W / 2, 510);
    for (const { btn, label, col } of [
      { btn: RESET_YES, label: "YES, RESET", col: "#a01828" },
      { btn: RESET_NO, label: "CANCEL", col: "#1a5a78" },
    ]) {
      const ov = inRect(mouse, btn.x, btn.y, btn.w, btn.h);
      ctx.fillStyle = col;
      ctx.globalAlpha = ov ? 1 : 0.8;
      ctx.beginPath();
      ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 40);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#fff";
      ctx.font = `800 28px ${BODY}`;
      ctx.fillText(label, btn.x + btn.w / 2, btn.y + 50);
    }
  }
}

function drawEnd() {
  ctx.fillStyle = mode === "win" ? "rgba(0,20,30,0.75)" : "rgba(10,0,5,0.78)";
  ctx.fillRect(0, 0, W, H);
  if (mode === "dead" && run.cause.includes("devoured")) {
    drawSprite(IMG.beast, W / 2, 620, 900);
  }
  if ((run.cause && run.cause.includes("octopus")) || mode === "win") {
    ctx.globalAlpha = 0.35;
    drawSprite(IMG.octopus, W / 2, 700, 900);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = "center";
  ctx.fillStyle = mode === "win" ? "#9fffd0" : "#ff8090";
  ctx.font = `110px ${DISPLAY}`;
  ctx.fillText(mode === "win" ? "The octopus is impressed!" : "The deep claims you", W / 2, 300);
  ctx.fillStyle = "#e8f8ff";
  ctx.font = `800 36px ${BODY}`;
  if (mode === "dead") {
    ctx.fillText(`You ${run.cause} at ${Math.floor(run.depth).toLocaleString()} m.`, W / 2, 400);
  } else {
    ctx.fillText(
      "You showed appreciation for the deep. The octopus will help save your world. +500 XP",
      W / 2,
      400,
    );
  }
  ctx.fillStyle = "#ffd070";
  ctx.font = `64px ${DISPLAY}`;
  ctx.fillText(`+${lastXp} XP`, W / 2, 520);
  ctx.font = `800 30px ${BODY}`;
  ctx.fillStyle = "#9cd";
  ctx.fillText("Press ENTER to upgrade and dive again", W / 2, 640);
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(viewScale, 0, 0, viewScale, offX, offY);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  if (mode === "title") {
    drawTitle();
    drawParticles();
    ctx.restore();
    return;
  }
  if (mode === "intro") {
    if (shake > 0) {
      ctx.translate((Math.random() - 0.5) * 24 * shake, (Math.random() - 0.5) * 24 * shake);
    }
    drawIntro();
    ctx.save();
    const t = Math.min(1, Math.max(0, (introT - JUMP_END) / (INTRO_END - JUMP_END)));
    const e = t * t * (3 - 2 * t);
    ctx.translate(0, -e * CAM_END);
    drawParticles();
    ctx.restore();
    ctx.restore();
    return;
  }
  if (shake > 0) {
    ctx.translate((Math.random() - 0.5) * 24 * shake, (Math.random() - 0.5) * 24 * shake);
  }
  drawWorld();
  drawEntities();
  if (run.boss) {
    drawBoss();
  }
  drawPlayer();
  drawWalls();
  drawDarkness();
  drawFrost();
  drawBeastWorld();
  drawParticles();
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,40,40,${flash * 0.5})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (run.narration) {
    drawNarration();
  }
  drawDarkGame();
  drawMazeText();
  const hudT = Math.min(1, Math.max(0, ((run.age || 0) - 0.6) / 2.5));
  ctx.globalAlpha = hudT * hudT * (3 - 2 * hudT);
  drawHud();
  ctx.globalAlpha = 1;
  if (mode === "choice") {
    drawChoice();
    drawParticles();
  } else if (mode === "challenge") {
    drawChallenge();
  } else if (mode === "quiz") {
    drawQuiz();
    drawParticles();
  } else if (mode === "dead" || mode === "win") {
    drawEnd();
  }
  ctx.restore();
}

// Abyssal cold: icy edges and colder snow tint below ~4,000 m.
function drawFrost() {
  const k = Math.max(0, Math.min(1, (run.depth - 3900) / 300));
  if (k <= 0) return;
  ctx.save();
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, "rgba(160,220,255,0)");
  g.addColorStop(1, `rgba(170,225,255,${0.22 * k})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = `rgba(225,245,255,${0.5 * k})`;
  for (let i = 0; i < 40; i++) {
    const x = (i * 263 + Math.sin(time * 0.7 + i) * 30) % W;
    const y = H - ((i * 419 + run.wallOff * 1.4) % (H + 20));
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

let last;
function frame(now) {
  const dt = last === undefined ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
