import { IMG } from "../assets/sprites.ts";
import { BODY, BOTTOM, DISPLAY, H, PLAYER_Y, W } from "../game/constants.ts";
import { ZONES } from "../game/content.ts";
import { LOG_FADE, SEQUENCE } from "../game/ending.ts";
import { LOG_BTN } from "../game/layout.ts";
import { clamp01, inRect, lerp } from "../game/math.ts";
import { SCHEDULE } from "../game/schedule.ts";
import { game, getRun } from "../game/state.ts";
import type { Run } from "../game/types.ts";
import { number, t } from "../i18n/index.ts";
import { ctx } from "../platform/canvas.ts";
import { scene } from "./visibility.ts";
import { input } from "../platform/input.ts";
import {
  SEQUENCE_LINES,
  recordLine,
  resultDetails,
  resultEpitaph,
  resultEyebrow,
  resultRows,
  resultTitle,
  sightingsLine,
} from "./copy.ts";
import { drawOctopus, drawSprite, redOctopus } from "./sprites.ts";
import { INK, fitFont, surfaceText, surfaceWrapped, trackedText } from "./text.ts";

const easeOut = (k: number) => 1 - (1 - k) ** 3;
const easeIn = (k: number) => k * k * k;

function fill(color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(scene.left, 0, scene.width, H);
}

// Full-screen gradients are slow to fill every frame in some browsers (Firefox draws
// canvases on the CPU), so the soft shapes are drawn once into small canvases and scaled.
function softStamp(size: number, paint: (g: CanvasRenderingContext2D, size: number) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  if (g) paint(g, size);
  return c;
}

// Clear inside H * 0.3 of the centre, fully red at W * 0.65, past the corners of the stage.
const VIGNETTE_R = W * 0.65;
const RED_VIGNETTE = softStamp(256, (g, n) => {
  const grad = g.createRadialGradient(
    n / 2,
    n / 2,
    (n / 2) * ((H * 0.3) / VIGNETTE_R),
    n / 2,
    n / 2,
    n / 2,
  );
  grad.addColorStop(0, "rgba(80,0,12,0)");
  grad.addColorStop(1, "rgba(80,0,12,1)");
  g.fillStyle = grad;
  g.fillRect(0, 0, n, n);
});

// The octopus's red flush around the edges of the screen.
export function redVignette(alpha: number) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const halfWidth = Math.max(VIGNETTE_R, scene.width / 2);
  ctx.drawImage(RED_VIGNETTE, W / 2 - halfWidth, H / 2 - VIGNETTE_R, halfWidth * 2, VIGNETTE_R * 2);
  ctx.restore();
}

const INK_BLOT = softStamp(256, (g, n) => {
  const grad = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  grad.addColorStop(0, "rgba(2,1,3,1)");
  grad.addColorStop(0.6, "rgba(2,1,3,0.85)");
  grad.addColorStop(1, "rgba(2,1,3,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, n, n);
});

// A dark disc with a soft edge and a clear centre, for the headlamp closing in.
const LAMP_HOLE = softStamp(512, (g, n) => {
  const grad = g.createRadialGradient(n / 2, n / 2, n * 0.2, n / 2, n / 2, n / 2);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(0,0,0,1)");
  g.fillStyle = grad;
  g.fillRect(0, 0, n, n);
});

function lampHole(x: number, y: number, r: number) {
  ctx.drawImage(LAMP_HOLE, x - r, y - r, r * 2, r * 2);
  // The surrounding black overlaps the stamp's own black rim, so no seam shows.
  const rim = Math.min(4, r * 0.1);
  ctx.fillStyle = "#000";
  const top = Math.max(0, y - r + rim);
  const bottom = Math.min(H, y + r - rim);
  ctx.fillRect(scene.left, 0, scene.width, top);
  ctx.fillRect(scene.left, bottom, scene.width, H - bottom);
  ctx.fillRect(scene.left, 0, Math.max(0, x - r + rim - scene.left), H);
  ctx.fillRect(x + r - rim, 0, Math.max(0, scene.right - x - r + rim), H);
}

// When each closing scene has gone fully dark, so the dive behind it needn't be drawn.
const AIR_DARK = 1.5;
const OCTOPUS_DARK = 1.75;
const BEAST_DARK = 0.5;

export function endingCoversStage() {
  const e = game.ending;
  if (!e || game.mode !== "dead") return false;
  if (e.t >= SEQUENCE[e.kind]) return true;
  if (e.kind === "air") return e.t >= AIR_DARK;
  if (e.kind === "octopus") return e.t >= OCTOPUS_DARK;
  if (e.kind === "beast") return e.t >= BEAST_DARK;
  return false;
}

// The out-of-air scene drains the colour from the stage with a CSS filter on the canvas,
// which the browser applies far more cheaply than a canvas blend over every pixel.
export function stageFilter() {
  const e = game.ending;
  if (game.mode !== "dead" || e?.kind !== "air" || e.t >= AIR_DARK) return "";
  return `grayscale(${easeOut(clamp01(e.t / 0.6)).toFixed(2)})`;
}

function sequenceLine(k: number, at: number) {
  const kind = game.ending?.kind;
  const line = kind && SEQUENCE_LINES[kind];
  if (!line || k < at) return;
  ctx.save();
  ctx.globalAlpha *= 1 - clamp01((k - (SEQUENCE[kind] - 0.35)) / 0.35);
  ctx.textAlign = "center";
  ctx.fillStyle = kind === "octopus" ? INK.octopus : INK.bone;
  ctx.font = `italic 400 40px ${BODY}`;
  surfaceText(t(line), W / 2, kind === "octopus" ? H / 2 + 80 : H * 0.7, k - at, 0.016);
  ctx.restore();
}

// ---------- the octopus: flush, grasp, ink ----------

const INK_BLOOMS = [
  { x: 0.5, y: 0.58, d: 0, r: 1.15 },
  { x: 0.2, y: 0.4, d: 0.25, r: 0.9 },
  { x: 0.8, y: 0.44, d: 0.4, r: 0.9 },
  { x: 0.4, y: 0.12, d: 0.55, r: 0.8 },
  { x: 0.72, y: 0.86, d: 0.3, r: 0.85 },
  { x: 0.08, y: 0.9, d: 0.5, r: 0.8 },
  { x: 0.94, y: 0.1, d: 0.6, r: 0.8 },
];

function drawOctopusEnding(k: number) {
  if (k < OCTOPUS_DARK) drawOctopusGrasp(k);
  else fill("#020103");
  if (k > 1.6) {
    ctx.save();
    ctx.globalAlpha *= 1 - clamp01((k - (SEQUENCE.octopus - 0.35)) / 0.35);
    ctx.textAlign = "center";
    ctx.fillStyle = INK.bone;
    ctx.font = `700 112px ${DISPLAY}`;
    surfaceText(resultTitle(), W / 2, H / 2 - 10, k - 1.6, 0.035);
    ctx.restore();
  }
  sequenceLine(k, 1.85);
}

function drawOctopusGrasp(k: number) {
  fill("rgba(0,4,12,0.72)");
  const grasp = easeOut(clamp01((k - 0.3) / 0.45));
  const bob = Math.sin(game.time * 1.4) * 10;
  drawOctopus(
    W / 2,
    330 + bob + grasp * 60,
    760 * (1 + 0.25 * grasp),
    game.time,
    Math.sin(game.time * 0.9) * 0.02,
    0.5 + 0.2 * clamp01(k / 0.3),
  );
  redVignette(0.55);

  // The diver is snatched up towards the octopus.
  const snatch = clamp01((k - 0.35) / 0.4);
  if (snatch < 1) {
    ctx.save();
    ctx.globalAlpha = clamp01(k / 0.15) * (1 - snatch);
    drawSprite(
      IMG.diver,
      W / 2,
      lerp(820, 430, easeOut(snatch)),
      120 * (1 - 0.6 * snatch),
      -snatch * 1.2,
    );
    ctx.restore();
  }

  // Arms whip in from both edges.
  const arms = redOctopus();
  if (arms) {
    const w = 2300;
    const h = (w * arms.height) / arms.width;
    const reach = lerp(2400, 1180, grasp);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.globalAlpha = 0.92 * clamp01((k - 0.25) / 0.15);
      ctx.translate(W / 2 + side * reach, 560 + Math.sin(game.time * 1.3 + side) * 12);
      ctx.rotate(side * (0.12 - grasp * 0.1) + Math.sin(game.time * 0.9 + side) * 0.02);
      if (side < 0) ctx.scale(-1, 1);
      ctx.drawImage(arms, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  // Ink blooms over everything.
  for (const b of INK_BLOOMS) {
    const grow = easeOut(clamp01((k - 0.8 - b.d * 0.6) / 0.6));
    if (grow <= 0) continue;
    const r = grow * 1000 * b.r;
    ctx.drawImage(INK_BLOT, b.x * W - r, b.y * H - r, r * 2, r * 2);
  }
  fill(`rgba(2,1,3,${clamp01((k - 1.4) / 0.35)})`);
}

// ---------- the woken creature: into the maw, then the dark ----------

const BEAST_EYES = [
  { x: -150, y: -40, r: 11 },
  { x: 150, y: -40, r: 11 },
  { x: -205, y: 10, r: 7 },
  { x: 205, y: 10, r: 7 },
  { x: -235, y: 52, r: 5 },
  { x: 235, y: 52, r: 5 },
];

function drawBeastEnding(k: number) {
  if (k < 0.5) {
    fill("rgba(40,0,4,0.7)");
    // The camera falls into the open mouth until the teeth fill the frame.
    const w = lerp(1500, 5600, easeIn(clamp01(k / 0.5)));
    const h = (w * (IMG.beast.naturalHeight || 974)) / (IMG.beast.naturalWidth || 730);
    drawSprite(IMG.beast, W / 2 + Math.sin(k * 60) * 8, H / 2 + 0.19 * h, w);
    const close = easeIn(clamp01((k - 0.36) / 0.14));
    ctx.fillStyle = "#000";
    ctx.fillRect(scene.left, 0, scene.width, (H / 2) * close);
    ctx.fillRect(scene.left, H - (H / 2) * close, scene.width, (H / 2) * close);
    return;
  }
  fill("#000");
  const eyes = clamp01((k - 0.65) / 0.35) * (1 - clamp01((k - 2.35) / 0.45));
  if (eyes > 0) {
    const pulse = 0.8 + 0.2 * Math.sin(k * 4);
    for (const e of BEAST_EYES) {
      const x = W / 2 + e.x;
      const y = 340 + e.y;
      const g = ctx.createRadialGradient(x, y, 0, x, y, e.r * 2.4);
      g.addColorStop(0, `rgba(255,236,236,${eyes})`);
      g.addColorStop(0.35, `rgba(240,40,52,${eyes * pulse})`);
      g.addColorStop(1, "rgba(240,40,52,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - e.r * 3, y - e.r * 3, e.r * 6, e.r * 6);
    }
  }
  sequenceLine(k, 0.9);
}

// ---------- out of air: colour drains, three bubbles, the lamp goes out ----------

function drawAirEnding(k: number, run: Run) {
  const dur = SEQUENCE.air;
  const fall = easeOut(clamp01(k / dur));
  const x = run.x;
  const y = PLAYER_Y + fall * 70;
  drawSprite(IMG.diver, x, y, 120, 0.2 + fall * 0.35, run.facing < 0);
  const drain = easeOut(clamp01(k / 0.6));
  fill(`rgba(0,4,10,${0.35 * drain})`);

  for (let i = 0; i < 3; i++) {
    const age = k - (0.15 + i * 0.25);
    if (age <= 0 || age > 1.4) continue;
    const bx = x + 14 + Math.sin(age * 5 + i) * 8;
    const by = PLAYER_Y + 10 - age * 150 - age * age * 40;
    ctx.strokeStyle = `rgba(220,240,255,${0.85 * (1 - age / 1.4)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, [16, 12, 9][i], 0, Math.PI * 2);
    ctx.stroke();
  }

  // The headlamp's circle shrinks to a point, then goes out.
  const shut = clamp01((k - 0.1) / 1.4);
  const close = shut * shut * (3 - 2 * shut);
  const r = lerp(1000, 14, close);
  lampHole(x, y - 20, r);
  if (close >= 1) {
    fill("#000");
    const spark = 1 - clamp01((k - 1.5) / 0.45);
    if (spark > 0) {
      ctx.fillStyle = `rgba(220,246,255,${spark})`;
      ctx.beginPath();
      ctx.arc(x, y - 20, 3 + 2 * spark, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  sequenceLine(k, 0.9);
}

// ---------- the dive log ----------

const ZONE_COLORS = ["#2b7fae", "#1c4a7e", "#14275a", "#0f1440", "#0a0a1e"];

function gaugeY(depth: number, top: number, height: number) {
  return top + (Math.min(BOTTOM, Math.max(0, depth)) / BOTTOM) * height;
}

function drawGauge(run: Run) {
  const x = 330;
  const top = 150;
  const height = 780;
  const w = 12;
  ZONES.forEach((z, i) => {
    const y0 = gaugeY(z.d, top, height);
    const y1 = gaugeY(ZONES[i + 1]?.d ?? BOTTOM, top, height);
    ctx.fillStyle = ZONE_COLORS[i] ?? ZONE_COLORS[ZONE_COLORS.length - 1];
    ctx.fillRect(x - w / 2, y0, w, y1 - y0);
    ctx.fillStyle = INK.faint;
    ctx.font = `400 20px ${BODY}`;
    ctx.textAlign = "right";
    ctx.fillText(t(z.name), x - 26, (y0 + y1) / 2 + 7);
  });
  const here = gaugeY(run.depth, top, height);
  ctx.fillStyle = INK.bone;
  ctx.fillRect(x - 1, top, 2, here - top);

  const labels: { y: number; text: string; color: string; tick: string }[] = [];
  for (const e of SCHEDULE) {
    const done = e.done(run) && !run.practice;
    const practised = run.practice === e.id;
    if (run.practice && !practised) continue;
    labels.push({
      y: gaugeY(e.depth, top, height),
      text: `${number(e.depth)} m · ${t(e.title)}${done || (practised && e.done(run)) ? " ✓" : ""}`,
      color: done || (practised && e.done(run)) ? INK.safe : INK.faint,
      tick: "rgba(200,220,240,0.3)",
    });
  }
  if (run.prevBest > 0 && !run.practice) {
    labels.push({
      y: gaugeY(run.prevBest, top, height),
      text: t("{depth} m · Best", { depth: number(run.prevBest) }),
      color: INK.reward,
      tick: INK.reward,
    });
  }
  const mark = game.mode === "win" ? INK.safe : INK.danger;
  labels.push({
    y: here,
    text: t("{depth} m · Here", { depth: number(Math.floor(run.depth)) }),
    color: mark,
    tick: mark,
  });
  labels.sort((a, b) => a.y - b.y);
  // Nudge labels apart so none overlap, keeping the last one inside the gauge.
  let last = -Infinity;
  for (const l of labels) {
    l.y = Math.max(l.y, last + 28);
    last = l.y;
  }
  const overflow = last - (top + height + 6);
  ctx.textAlign = "left";
  ctx.font = `400 20px ${BODY}`;
  for (const l of labels) {
    const ly = l.y - Math.max(0, overflow);
    ctx.fillStyle = l.tick;
    ctx.fillRect(x + 10, ly - 1, 20, 1.5);
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, x + 38, ly + 7);
  }
  ctx.fillStyle = mark;
  ctx.beginPath();
  ctx.arc(x, here, 10, 0, Math.PI * 2);
  ctx.fill();
}

let buttonHover = 0;

// A quiet outlined button with the key that also triggers it, set like a keycap.
function logButton(y: number, label: string, key: string, alpha: number) {
  const r = LOG_BTN;
  ctx.font = `700 22px ${DISPLAY}`;
  const labelW = ctx.measureText(label).width + label.length * 4;
  ctx.font = `700 15px ${BODY}`;
  const keyW = ctx.measureText(key).width + key.length * 2 + 24;
  r.y = y;
  r.w = 36 + labelW + 22 + keyW + 18;
  const over = alpha > 0.5 && inRect(input.mouse, r.x, r.y, r.w, r.h);
  buttonHover += ((over ? 1 : 0) - buttonHover) * 0.25;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 6);
  ctx.fillStyle = `rgba(234,242,255,${0.04 + 0.08 * buttonHover})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(234,242,255,${0.28 + 0.4 * buttonHover})`;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillStyle = INK.bone;
  ctx.font = `700 22px ${DISPLAY}`;
  trackedText(label, r.x + 36, r.y + r.h / 2 + 8, 4);
  const kx = r.x + r.w - 18 - keyW;
  ctx.beginPath();
  ctx.roundRect(kx, r.y + r.h / 2 - 15, keyW, 30, 4);
  ctx.strokeStyle = "rgba(234,242,255,0.3)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = INK.muted;
  ctx.font = `700 15px ${BODY}`;
  ctx.textAlign = "center";
  trackedText(key, kx + keyW / 2, r.y + r.h / 2 + 5, 2);
  ctx.restore();
}

function drawDiveLog(run: Run, age: number) {
  drawGauge(run);
  const x = 700;
  const right = 1740;
  ctx.textAlign = "left";
  ctx.fillStyle = game.mode === "win" ? INK.safe : "rgba(255,90,104,0.85)";
  ctx.font = `700 22px ${DISPLAY}`;
  trackedText(resultEyebrow(run), x, 220, 6);
  ctx.fillStyle = INK.bone;
  fitFont(resultTitle(), "700", 92, DISPLAY, right - x);
  surfaceText(resultTitle(), x, 318, age * 1.6, 0.03);
  ctx.fillStyle = "rgba(226,218,250,0.86)";
  ctx.font = `italic 400 32px ${BODY}`;
  const epitaphLines = surfaceWrapped(resultEpitaph(run), x, 384, right - x, 42, age - 0.2, 0.012);
  let y = 384 + (epitaphLines - 1) * 42;
  const details = resultDetails(run);
  if (details) {
    y += 52;
    ctx.fillStyle = INK.muted;
    ctx.font = `400 26px ${BODY}`;
    ctx.fillText(details, x, y);
  }
  y += 40;
  const rows = resultRows(run);
  const total = game.lastXp;
  rows.forEach((row, i) => {
    const shownXp = Math.round(row.xp * easeOut(clamp01((age - 0.3 - i * 0.15) / 0.7)));
    ctx.save();
    ctx.globalAlpha *= clamp01((age - 0.3 - i * 0.15) / 0.3);
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    ctx.fillRect(x, y, right - x, 1);
    ctx.fillStyle = "rgba(225,235,255,0.82)";
    ctx.font = `400 28px ${BODY}`;
    ctx.textAlign = "left";
    ctx.fillText(row.label, x, y + 40);
    ctx.fillStyle = INK.reward;
    ctx.font = `700 30px ${DISPLAY}`;
    ctx.textAlign = "right";
    ctx.fillText("+" + number(shownXp), right, y + 40);
    ctx.restore();
    y += 58;
  });
  if (rows.length) {
    const ta = clamp01((age - 0.3 - rows.length * 0.15) / 0.3);
    const shown = Math.round(total * easeOut(clamp01((age - 0.5 - rows.length * 0.15) / 0.9)));
    ctx.save();
    ctx.globalAlpha *= ta;
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(x, y, right - x, 1);
    ctx.fillStyle = INK.bone;
    ctx.font = `700 32px ${BODY}`;
    ctx.textAlign = "left";
    ctx.fillText(t("Total"), x, y + 54);
    ctx.fillStyle = INK.reward;
    ctx.font = `700 52px ${DISPLAY}`;
    ctx.textAlign = "right";
    ctx.fillText(t("{cost} XP", { cost: "+" + number(shown) }), right, y + 58);
    ctx.restore();
    y += 80;
  }
  ctx.save();
  ctx.globalAlpha *= clamp01((age - 1) / 0.4);
  ctx.textAlign = "left";
  ctx.fillStyle = run.practice ? INK.muted : INK.reward;
  ctx.font = `400 26px ${BODY}`;
  ctx.fillText(recordLine(run), x, y + 34);
  ctx.fillStyle = INK.faint;
  ctx.font = `400 24px ${BODY}`;
  ctx.fillText(sightingsLine(run), x, y + 72);
  ctx.restore();

  logButton(y + 130, t("BACK TO TITLE"), t("ENTER"), clamp01((age - 0.6) / 0.4));
}

export function drawEnding() {
  const e = game.ending;
  if (!e) return;
  const run = getRun();
  const k = e.t;
  const dur = SEQUENCE[e.kind];
  if (k < dur) {
    if (e.kind === "octopus") drawOctopusEnding(k);
    else if (e.kind === "beast") drawBeastEnding(k);
    else if (e.kind === "air") drawAirEnding(k, run);
    else if (e.kind === "ended") fill(`rgba(2,3,8,${clamp01(k / dur)})`);
    return;
  }
  const a = clamp01((k - dur) / LOG_FADE);
  if (e.kind === "win") {
    fill(`rgba(0,6,14,${0.88 * a})`);
    ctx.save();
    ctx.globalAlpha = 0.16 * a;
    drawOctopus(W / 2 + 420, 560, 1100, game.time);
    ctx.restore();
  } else {
    fill("#020308");
  }
  // On touch screens the dive log is a page of its own, over this backdrop.
  if (input.touch) return;
  ctx.save();
  ctx.globalAlpha = a;
  drawDiveLog(run, k - dur);
  ctx.restore();
}

// The out-of-air sequence draws its own sinking diver.
export function hideDiverForEnding() {
  return game.mode === "dead" && game.ending?.kind === "air";
}
