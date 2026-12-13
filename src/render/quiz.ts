import { IMG } from "../assets/sprites.ts";
import { BODY, DISPLAY, H, W } from "../game/constants.ts";
import { quizRect } from "../game/layout.ts";
import { clamp01, inRect } from "../game/math.ts";
import { SWIM_DWELL } from "../game/minigames.ts";
import { game, getRun } from "../game/state.ts";
import type { Quiz } from "../game/types.ts";
import { t } from "../i18n/index.ts";
import { ctx } from "../platform/canvas.ts";
import { input } from "../platform/input.ts";
import { quizDialogue } from "./copy.ts";
import { drawOctopus, drawSprite } from "./sprites.ts";
import { INK, surfaceText, surfaceWrapped, trackedText } from "./text.ts";
import { darkPool, wrapLines } from "./ui.ts";

type AnswerState = "idle" | "hover" | "right" | "wrong" | "dim";

function answerState(q: Quiz, i: number): AnswerState {
  const c = q.questions[q.qi].c;
  if (q.stage === "answer") return i === c ? "right" : i === q.picked ? "wrong" : "dim";
  if (q.picked >= 0) {
    if (i !== q.picked) return "idle";
    return i === c ? "right" : "wrong";
  }
  if (q.style === "swim") return q.dwell[i] > 0 ? "hover" : "idle";
  const r = quizRect(i, q.style);
  return inRect(input.mouse, r.x, r.y, r.w, r.h) ? "hover" : "idle";
}

const PLATE_FILL: Record<AnswerState, string> = {
  idle: "60,36,110",
  hover: "112,76,196",
  right: "22,128,100",
  wrong: "140,14,34",
  dim: "50,34,80",
};

// An answer plate. Left-aligned answers fade out to the right; centred ones are filled evenly.
function plate(
  r: { x: number; y: number; w: number; h: number },
  state: AnswerState,
  even = false,
) {
  const rgb = PLATE_FILL[state];
  const strong = state === "idle" || state === "dim" ? 0.55 : 0.85;
  const radius = Math.min(r.h / 2, 40);
  if (even) {
    ctx.fillStyle = `rgba(${rgb},${strong * 0.7})`;
  } else {
    const g = ctx.createLinearGradient(r.x, 0, r.x + r.w, 0);
    g.addColorStop(0, `rgba(${rgb},${strong})`);
    g.addColorStop(0.7, `rgba(${rgb},${strong * 0.4})`);
    g.addColorStop(1, `rgba(${rgb},0.05)`);
    ctx.fillStyle = g;
  }
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radius);
  ctx.fill();
  if (state === "wrong") {
    // Ink bleeding out of the wrong answer.
    const bx = r.x + r.w * 0.78;
    const by = r.y + r.h * 0.4;
    const ink = ctx.createRadialGradient(bx, by, 0, bx, by, r.h * 1.6);
    ink.addColorStop(0, "rgba(8,0,4,0.95)");
    ink.addColorStop(0.45, "rgba(8,0,4,0.55)");
    ink.addColorStop(1, "rgba(8,0,4,0)");
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, radius);
    ctx.clip();
    ctx.fillStyle = ink;
    ctx.fillRect(r.x, r.y - r.h, r.w, r.h * 3);
    ctx.restore();
  }
}

// The number key, set in a small pearl.
function keyPearl(x: number, y: number, n: number, state: AnswerState) {
  const g = ctx.createRadialGradient(x - 6, y - 7, 2, x, y, 22);
  const [a, b, c] =
    state === "wrong"
      ? ["#ffc2c8", "#e0404f", "#5a0510"]
      : state === "right"
        ? ["#ffffff", "#b9ffe6", "#3fa784"]
        : ["#ffffff", "#e3d6ff", "#9a83d0"];
  g.addColorStop(0, a);
  g.addColorStop(0.45, b);
  g.addColorStop(1, c);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = state === "wrong" ? "#fff" : "#1a1030";
  ctx.font = `700 21px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.fillText(String(n), x, y + 8);
}

function textColor(state: AnswerState) {
  return state === "right" ? "#eafff6" : state === "wrong" ? "#ffd6da" : "#e4e8ff";
}

function hintText(q: Quiz) {
  if (q.stage === "answer") {
    return input.touch ? t("TAP · FACE HER JUDGEMENT") : t("ENTER · FACE HER JUDGEMENT");
  }
  return input.touch ? t("TAP TO CONTINUE") : t("ENTER TO CONTINUE");
}

function drawHint(q: Quiz, y: number) {
  const ready = q.stage === "answer" ? 0.8 : 0.4;
  const a = clamp01((q.t - ready) / 0.4);
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.fillStyle = INK.faint;
  ctx.font = `700 18px ${DISPLAY}`;
  ctx.textAlign = "center";
  trackedText(hintText(q), W / 2, y, 5);
  ctx.restore();
}

// The octopus's verdict, centred on `y` however many lines it wraps to.
function drawVerdict(q: Quiz, y: number, maxW = 1200) {
  const cur = q.questions[q.qi];
  ctx.fillStyle = INK.octopus;
  ctx.font = `italic 400 36px ${BODY}`;
  ctx.textAlign = "center";
  const text = t("“Wrong. {fact}”", { fact: t(cur.fact) });
  const lines = wrapLines(text, maxW).length;
  surfaceWrapped(text, W / 2, y - ((lines - 1) * 46) / 2, maxW, 46, q.t, 0.02);
}

function drawSpeech(q: Quiz, y: number) {
  ctx.fillStyle = INK.octopus;
  ctx.font = `italic 400 40px ${BODY}`;
  ctx.textAlign = "center";
  surfaceWrapped(quizDialogue(q), W / 2, y, 1100, 54, q.t, 0.035);
}

// Once judged, the octopus's verdict takes the question's place.
function drawQuestion(q: Quiz, y: number, size = 40) {
  const cur = q.questions[q.qi];
  if (q.stage === "answer") {
    drawVerdict(q, y - 8);
    return;
  }
  ctx.save();
  ctx.fillStyle = INK.bone;
  ctx.font = `700 ${size}px ${BODY}`;
  ctx.textAlign = "center";
  const lines = wrapLines(t(cur.q), 1200);
  const top = y - ((lines.length - 1) * (size + 8)) / 2;
  lines.forEach((l, i) => surfaceText(l, W / 2, top + i * (size + 8), q.t * 2.5, 0.012));
  ctx.restore();
}

function drawPool(q: Quiz) {
  darkPool(W / 2, 830, 780, 330);
  if (q.stage === "speech") {
    drawSpeech(q, 720);
    drawHint(q, 1000);
    return;
  }
  drawQuestion(q, 636);
  q.questions[q.qi].opts.forEach((o, i) => {
    const r = quizRect(i, "pool");
    const state = answerState(q, i);
    ctx.save();
    if (state === "dim") ctx.globalAlpha *= 0.35;
    plate(r, state);
    keyPearl(r.x + 44, r.y + r.h / 2, i + 1, state);
    ctx.fillStyle = textColor(state);
    ctx.font = `700 32px ${BODY}`;
    ctx.textAlign = "left";
    ctx.fillText(t(o), r.x + 86, r.y + r.h / 2 + 11, r.w - 120);
    ctx.restore();
  });
  if (q.stage === "answer") drawHint(q, 1010);
}

function drawSwim(q: Quiz) {
  darkPool(W / 2, 830, 960, 360);
  if (q.stage === "speech") {
    drawSpeech(q, 720);
    drawHint(q, 1000);
    return;
  }
  if (q.stage !== "answer") drawQuestion(q, 620);
  q.questions[q.qi].opts.forEach((o, i) => {
    const r = quizRect(i, "swim");
    const state = answerState(q, i);
    ctx.save();
    if (state === "dim") ctx.globalAlpha *= 0.35;
    plate(r, state, true);
    ctx.fillStyle = textColor(state);
    ctx.textAlign = "center";
    let size = 34;
    ctx.font = `700 ${size}px ${BODY}`;
    let lines = wrapLines(t(o), r.w - 70);
    while (lines.length > 3 && size > 24) {
      size -= 2;
      ctx.font = `700 ${size}px ${BODY}`;
      lines = wrapLines(t(o), r.w - 70);
    }
    const lead = size * 1.2;
    lines.forEach((l, k) =>
      ctx.fillText(
        l,
        r.x + r.w / 2,
        r.y + r.h / 2 + size * 0.34 + (k - (lines.length - 1) / 2) * lead,
      ),
    );
    const fill = clamp01(q.dwell[i] / SWIM_DWELL);
    if (fill > 0 && q.picked < 0) {
      ctx.fillStyle = "rgba(230,220,255,0.85)";
      ctx.beginPath();
      ctx.roundRect(r.x + 40, r.y + r.h - 18, (r.w - 80) * fill, 4, 2);
      ctx.fill();
    }
    ctx.restore();
  });
  const d = q.diver;
  drawSprite(IMG.diver, d.x, d.y, 120, d.vx / 3000 + Math.sin(game.time * 2) * 0.05, d.facing < 0);
  if (q.stage === "answer") {
    drawVerdict(q, 772);
    drawHint(q, 1062);
  } else if (q.qi === 0 && q.picked < 0) {
    ctx.save();
    ctx.globalAlpha *= clamp01(1.5 - q.t / 3);
    ctx.fillStyle = INK.faint;
    ctx.font = `700 18px ${DISPLAY}`;
    ctx.textAlign = "center";
    trackedText(
      input.touch
        ? t("SWIM INTO AN ANSWER WITH THE ARROWS")
        : t("SWIM INTO AN ANSWER · WASD OR ARROWS"),
      W / 2,
      1062,
      5,
    );
    ctx.restore();
  }
}

export function drawQuiz() {
  const run = getRun();
  const q = run.quiz;
  if (!q) return;
  ctx.fillStyle = "rgba(0,4,12,0.72)";
  ctx.fillRect(0, 0, W, H);
  const bob = Math.sin(game.time * 1.4) * 10;
  // Angered, the octopus flushes red, the way real octopuses change colour.
  const flush = q.stage === "answer" ? clamp01(q.t / 0.5) : 0;
  drawOctopus(
    W / 2,
    330 + bob,
    760,
    game.time,
    Math.sin(game.time * 0.9) * 0.02,
    flush > 0 ? `rgba(170,18,34,${0.5 * flush})` : "",
  );
  if (flush > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.65);
    g.addColorStop(0, "rgba(80,0,12,0)");
    g.addColorStop(1, `rgba(80,0,12,${0.5 * flush})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.save();
  if (q.style === "swim") drawSwim(q);
  else drawPool(q);
  ctx.restore();
}
