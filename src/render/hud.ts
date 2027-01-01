import { beastGap } from "../game/beast.ts";
import type { Run } from "../game/types.ts";
import { animalFrames, eelFrames, IMG, anglerFrames } from "../assets/sprites.ts";
import { BODY, BOTTOM, DISPLAY, H, W } from "../game/constants.ts";
import { MILESTONES, zoneAt } from "../game/content.ts";
import { SCHEDULE, upcomingEvent } from "../game/schedule.ts";
import { INK, fitFont, surfaceText, trackedText, CAPTION_W } from "./text.ts";
import { t, number } from "../i18n/index.ts";
import { milestoneDepth, sightingText } from "./copy.ts";
import { ctx, viewport } from "../platform/canvas.ts";
import { scene } from "./visibility.ts";
import { drawRippling } from "./sprites.ts";
import { game, getRun } from "../game/state.ts";
import { glow } from "./lighting.ts";
import { panel, wrapLines } from "./ui.ts";

function bar(
  x: number,
  y: number,
  w: number,
  h: number,
  frac: number,
  color: string,
  label: string,
) {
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

export function drawHud() {
  const run = getRun();
  const r = run;
  // Quiet, floating readout: no enclosing panel or bright border.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.8)";
  ctx.shadowBlur = 5;
  ctx.fillStyle = "rgba(220,244,252,0.88)";
  ctx.textAlign = "left";
  ctx.font = `48px ${DISPLAY}`;
  ctx.fillText(number(Math.floor(r.depth)) + " m", 46, 76);
  ctx.restore();
  bar(48, 91, 310, 18, r.air / r.maxAir, r.air < 25 ? "#ff7070" : "#63c7df", t("AIR"));
  bar(
    48,
    117,
    310,
    18,
    r.dist / 100,
    r.dist > 70 ? "#d95969" : "#9b76bd",
    r.beast ? t("DISTURBANCE · AWAKE") : t("DISTURBANCE"),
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
  ctx.fillText(number(BOTTOM) + " m", gaugeX - 8, 944);
  for (const d of [...SCHEDULE.map((e) => e.depth), BOTTOM]) {
    ctx.fillStyle = "rgba(255,208,112,0.65)";
    ctx.fillRect(gaugeX - 3, 140 + 800 * (d / BOTTOM), 12, 2);
  }

  // Small text and hairline cooldown instead of a glowing dash badge.
  const cd = Math.min(1, Math.max(0, r.dashT / r.dashCd));
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(213,236,242,0.72)";
  ctx.font = `800 15px ${BODY}`;
  ctx.fillText(
    cd > 0
      ? t("DASH {seconds} s", { seconds: number(Math.ceil(r.dashT * 10) / 10) })
      : t("DASH READY · SPACE"),
    48,
    164,
  );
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
  ctx.fillText(t(zone.name), 46, 222);
  const next = MILESTONES[r.msIndex];
  const upcoming = upcomingEvent(r);
  const nextEvent = upcoming ? { d: upcoming.depth, t: t(upcoming.title) } : null;
  ctx.font = `600 18px ${BODY}`;
  ctx.fillStyle = "rgba(170,210,225,0.78)";
  let ly = 250;
  if (next) {
    ctx.fillText(
      t("Next: {title} · {depth}", { title: t(next.title), depth: milestoneDepth(next) }),
      48,
      ly,
    );
    ly += 24;
  }
  if (nextEvent && (!next || nextEvent.d < next.d)) {
    ctx.fillText(
      t("Ahead: {title} · {depth}", { title: nextEvent.t, depth: number(nextEvent.d) + " m" }),
      48,
      ly,
    );
  }
  ctx.restore();

  if (r.boss) {
    panel(W / 2 - 300, 30, 600, 90);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd070";
    ctx.font = `40px ${DISPLAY}`;
    ctx.fillText(
      t("{title} — survive {seconds} s", { title: t(r.boss.title), seconds: Math.ceil(r.boss.t) }),
      W / 2,
      90,
      550,
    );
  }
  if (r.depth < 150 && !r.narration) {
    ctx.textAlign = "center";
    ctx.font = `800 28px ${BODY}`;
    ctx.fillStyle = "rgba(230,250,255,0.85)";
    ctx.fillText(
      t("A/D or ←/→ to steer · Space/Shift to dash · grab bubbles for air, pearls for power"),
      W / 2,
      H - 60,
    );
  }
  if (r.beast) {
    const showingFact = !!r.fact && (game.mode === "play" || game.mode === "choice");
    const below = showingFact || r.activeEvent;
    drawBeastCam(
      showingFact && r.activeEvent ? 100 : W - 520,
      below ? H - 190 - BEAST_CAM_HEIGHT : 40,
    );
  }
}

export function drawAnimalFact(r: Run) {
  if (!r.fact) return;
  const age = r.age - r.fact.t0;
  const dur = r.fact.until - r.fact.t0;
  const { id } = r.fact;
  const fact = sightingText(id);
  const f =
    id === "anglerfish"
      ? (anglerFrames[0]?.image ?? IMG.angler)
      : id === "eel"
        ? eelFrames[0]
        : animalFrames[id]?.[0];
  const a = Math.min(1, age / 0.4, (dur - age) / 0.5);
  const px = (W + CAPTION_W) / 2 + 20;
  const pw = W - 70 - px;
  const textX = px + 122;
  ctx.save();
  ctx.font = `400 22px ${BODY}`;
  const lines = wrapLines(fact, pw - 140);
  const ph = Math.max(156, 66 + lines.length * 28);
  const barHeight = r.narration && game.mode === "play" ? cinematicBars(r.narration.t).height : 0;
  const py = r.activeEvent && game.mode === "play" ? H - 190 - ph : barHeight + 24;
  ctx.globalAlpha = Math.max(0, a);
  panel(px, py, pw, ph, "255,217,138");
  if (f?.width) {
    const s = Math.min(98 / f.width, (ph - 30) / f.height);
    ctx.drawImage(
      f,
      px + 61 - (f.width * s) / 2,
      py + (ph - f.height * s) / 2,
      f.width * s,
      f.height * s,
    );
  }
  ctx.textAlign = "left";
  ctx.fillStyle = INK.reward;
  ctx.font = `700 18px ${DISPLAY}`;
  trackedText(t("NEW SIGHTING"), textX, py + 34, 3);
  ctx.fillStyle = "rgba(230,248,255,0.95)";
  ctx.font = `400 22px ${BODY}`;
  lines.forEach((l, i) => ctx.fillText(l, textX, py + 68 + i * 28));
  ctx.restore();
}

const BEAST_CAM_WIDTH = 420;
const BEAST_CAM_HEIGHT = 260;

export function drawLetterboxBeastCam() {
  const { offX, offY, viewScale } = viewport;
  if (viewScale <= 0) return;
  const gutterX = offX / viewScale;
  const gutterY = offY / viewScale;
  const padding = 24;
  // Fit the camera in the letterbox created by the stage's fixed aspect ratio.
  const sideScale = (gutterX - 2 * padding) / BEAST_CAM_WIDTH;
  const topScale = (gutterY - 2 * padding) / BEAST_CAM_HEIGHT;
  const scale = Math.min(1, Math.max(sideScale, topScale));
  if (scale < 0.4) return;

  const onSide = sideScale > topScale;
  const x = onSide ? W + (gutterX - BEAST_CAM_WIDTH * scale) / 2 : W - BEAST_CAM_WIDTH * scale;
  const y = onSide ? padding : -(gutterY + BEAST_CAM_HEIGHT * scale) / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  drawBeastCam(0, 0, false);
  ctx.restore();
}

export function drawBeastCam(x = W - 520, y = 40, labels = true) {
  const run = getRun();
  const b = run.beast;
  if (!b) return;
  const w = BEAST_CAM_WIDTH;
  const h = BEAST_CAM_HEIGHT;
  const gap = beastGap(b, run.depth);
  const prog = b.initialGap > 0 ? Math.max(0, 1 - gap / b.initialGap) : 1;
  const camScroll = BOTTOM - b.depth;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.clip();
  ctx.fillStyle = "#020005";
  ctx.fillRect(x, y, w, h);
  // zoomed-out view: trench walls scroll down past the climbing beast
  const wallW = 90;
  const tile = 120;
  const sc = (camScroll * 1.5) % tile;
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
  const ls = camScroll * 4;
  for (let i = 0; i < 18; i++) {
    const lx = x + wallW + 10 + ((i * 53) % (w - wallW * 2 - 20));
    const ly = y + ((i * 71 + ls) % (h + 80)) - 40;
    ctx.fillRect(lx, ly, 2, 26);
  }
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x, y, w, h);
  const by = y + h * 0.58 + Math.sin(game.time * 6) * 3;
  ctx.globalAlpha = 0.75 + prog * 0.25;
  drawRippling(IMG.beast, x + w / 2, by, 140 + prog * 30, game.time);
  ctx.globalAlpha = 0.15 + prog * 0.25;
  glow(x + w / 2, by, 200, "rgb(255,30,40)");
  ctx.globalAlpha = 1;
  if (labels) {
    ctx.fillStyle = "#ff9aa4";
    ctx.font = `800 18px ${BODY}`;
    ctx.textAlign = "right";
    ctx.fillText(
      t("{depth} m · {gap} m below you", {
        depth: number(Math.round(b.depth)),
        gap: number(Math.round(gap)),
      }),
      x + w - 14,
      y + h - 14,
    );
  }
  // scanlines
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let i = 0; i < h; i += 4) {
    ctx.fillRect(x, y + i, w, 1);
  }
  ctx.restore();
  ctx.strokeStyle = Math.floor(game.time * 3) % 2 ? "#ff3040" : "#801020";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.stroke();
  if (labels) {
    ctx.fillStyle = "#ff6070";
    ctx.font = `800 20px ${BODY}`;
    ctx.textAlign = "left";
    ctx.fillText(t("● CAM 2 — TRENCH FLOOR"), x + 14, y + 30);
    ctx.textAlign = "right";
    ctx.font = `36px ${DISPLAY}`;
  }
}

function cinematicBars(remaining: number) {
  const age = 7 - remaining;
  const opacity = Math.max(0, Math.min(1, age / 0.8, remaining / 0.8));
  return { age, opacity, height: 170 * (1 - (1 - opacity) ** 3) };
}

export function drawNarration(n: NonNullable<Run["narration"]>) {
  const { age, opacity, height: bh } = cinematicBars(n.t);
  ctx.fillStyle = "#000";
  ctx.fillRect(scene.left, 0, scene.width, bh);
  ctx.fillRect(scene.left, H - bh, scene.width, bh);
  ctx.globalAlpha = opacity;
  ctx.textAlign = "center";
  ctx.fillStyle = INK.bone;
  const title = t(n.m.title) + " · " + milestoneDepth(n.m);
  fitFont(title, "400", 64, DISPLAY, CAPTION_W);
  surfaceText(title, W / 2, bh - 60, age - 0.2);
  ctx.fillStyle = INK.narrator;
  n.m.facts.forEach((f, i) => {
    fitFont(t(f), "700", 34, BODY, W - 120);
    surfaceText(t(f), W / 2, H - bh + 80 + i * 45, age - 0.7 - i * 0.6, 0.014);
  });
  ctx.globalAlpha = 1;
}
