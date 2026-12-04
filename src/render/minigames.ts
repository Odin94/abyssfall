import { BODY, CHALLENGE_AIR_LOSS, DISPLAY, H, W } from "../game/constants.ts";
import { IMG } from "../assets/sprites.ts";
import { MAZE_INSTRUCTIONS } from "../game/maze.ts";
import { OCTO_SPEECH } from "../game/content.ts";
import { ctx } from "../platform/canvas.ts";
import { drawSprite } from "./sprites.ts";
import { game, getRun } from "../game/state.ts";
import { inRect } from "../game/math.ts";
import { t } from "../i18n/index.ts";
import { input } from "../platform/input.ts";
import { panel, wrapLines, wrapText } from "./ui.ts";
import { quizRect } from "../game/layout.ts";

export function drawMazeText() {
  const run = getRun();
  const m = run.maze;
  if (!m || m.textT <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, m.textT);
  ctx.textAlign = "center";
  ctx.font = `56px ${DISPLAY}`;
  ctx.fillStyle = "#efe0ff";
  ctx.shadowColor = "rgba(180,120,255,0.8)";
  ctx.shadowBlur = 20;
  ctx.fillText(t("Comb Jelly Swarm"), W / 2, 200);
  ctx.font = `800 26px ${BODY}`;
  ctx.fillText(t(MAZE_INSTRUCTIONS), W / 2, 250);
  ctx.restore();
}

export function drawQuiz() {
  const run = getRun();
  const q = run.quiz;
  if (!q) return;
  ctx.fillStyle = "rgba(0,4,12,0.72)";
  ctx.fillRect(0, 0, W, H);
  const bob = Math.sin(game.time * 1.4) * 10;
  drawSprite(IMG.octopus, W / 2, 330 + bob, 640, Math.sin(game.time * 0.9) * 0.03);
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
    ctx.fillText(t("\uD83D\uDC19 THE GIANT OCTOPUS"), W / 2, 610);
    ctx.fillStyle = "#f2e6ff";
    ctx.font = `600 38px ${BODY}`;
    const lines = wrapLines(t(OCTO_SPEECH[q.page]), 1000);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 700 + i * 52));
    ctx.fillStyle = "rgba(220,200,255,0.6)";
    ctx.font = `800 22px ${BODY}`;
    ctx.fillText(t("Press Enter or click to continue"), W / 2, 1010);
  } else {
    const cur = q.questions[q.qi];
    ctx.fillStyle = "#d9a6ff";
    ctx.font = `800 22px ${BODY}`;
    ctx.fillText(
      t("QUESTION {number} / {total}", { number: q.qi + 1, total: q.questions.length }),
      W / 2,
      605,
    );
    ctx.fillStyle = "#f2e6ff";
    ctx.font = `600 36px ${BODY}`;
    const lines = wrapLines(t(cur.q), 1040);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 650 + i * 40 - (lines.length - 1) * 20));
    cur.opts.forEach((o, i) => {
      const r = quizRect(i);
      const over = q.picked < 0 && inRect(input.mouse, r.x, r.y, r.w, r.h);
      let fill = over ? "rgba(90,60,140,0.95)" : "rgba(40,24,70,0.9)";
      if (q.picked >= 0 && i === q.picked)
        fill = i === cur.c ? "rgba(30,140,90,0.95)" : "rgba(170,30,50,0.95)";
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 18);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `600 32px ${BODY}`;
      ctx.fillText(`[${i + 1}]  ${t(o)}`, W / 2, r.y + 58, r.w - 40);
    });
  }
  ctx.restore();
}

export function drawDarkGame() {
  const run = getRun();
  const d = run.dark;
  if (!d || d.textT <= 0) return;
  const a = Math.min(1, d.textT * 2);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = "center";
  ctx.font = `64px ${DISPLAY}`;
  ctx.shadowColor = "rgba(180,120,255,0.8)";
  ctx.shadowBlur = 20;
  ctx.fillStyle = "#f2e6ff";
  ctx.fillText(t(d.text), W / 2, 315, W - 100);
  ctx.restore();
}

const ARROWS = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
export function drawChallenge() {
  const run = getRun();
  const ch = run.challenge;
  if (!ch) return;
  ctx.fillStyle = "rgba(0,0,10,0.65)";
  ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 560, 240, 1120, 560);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd070";
  ctx.font = `68px ${DISPLAY}`;
  ctx.fillText(t(ch.def.title), W / 2, 330, 1040);
  ctx.font = `800 26px ${BODY}`;
  ctx.fillStyle = ch.t < 3 ? "#ff7080" : "#9cd";
  ctx.fillText(
    t("Time: {seconds} s   ·   failure costs {air} air", {
      seconds: Math.ceil(ch.t),
      air: CHALLENGE_AIR_LOSS,
    }),
    W / 2,
    380,
  );
  if ("riddle" in ch) {
    ctx.fillStyle = "#e8f8ff";
    ctx.font = `800 34px ${BODY}`;
    wrapText(t(ch.riddle.q), W / 2, 460, 980, 44);
    ch.riddle.a.forEach((a, i) => {
      ctx.fillStyle = "#6ef";
      ctx.fillText(`[${i + 1}]  ${t(a)}`, W / 2, 590 + i * 60);
    });
  } else {
    ctx.fillStyle = "#e8f8ff";
    ctx.font = `800 30px ${BODY}`;
    ctx.fillText(t("Tentacles grip you! Press the arrows in order:"), W / 2, 460);
    ch.seq.forEach((k, i) => {
      const x = W / 2 - 250 + i * 100;
      ctx.fillStyle = i < ch.pos ? "#4f8" : i === ch.pos ? "#ffd070" : "#567";
      ctx.font = `80px ${DISPLAY}`;
      ctx.fillText(ARROWS[k], x, 600);
    });
  }
}
