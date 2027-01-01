import { BODY, CHALLENGE_AIR_LOSS, DISPLAY, H, W } from "../game/constants.ts";
import { MAZE_INSTRUCTIONS } from "../game/maze.ts";
import { ctx } from "../platform/canvas.ts";
import { scene } from "./visibility.ts";
import { game, getRun } from "../game/state.ts";
import { t } from "../i18n/index.ts";
import { panel, wrapText } from "./ui.ts";
import { CAPTION_W, INK, fitFont, surfaceText, surfaceWrapped } from "./text.ts";

const MAZE_TEXT_TIME = 3.5;

export function drawMazeText() {
  const run = getRun();
  const m = run.maze;
  if (!m || m.textT <= 0) return;
  ctx.save();
  const age = MAZE_TEXT_TIME - m.textT;
  ctx.globalAlpha = Math.min(1, m.textT);
  ctx.textAlign = "center";
  fitFont(t("Comb Jelly Swarm"), "400", 56, DISPLAY, CAPTION_W);
  ctx.fillStyle = INK.bone;
  surfaceText(t("Comb Jelly Swarm"), W / 2, 200, age);
  ctx.font = `700 26px ${BODY}`;
  ctx.fillStyle = INK.narrator;
  surfaceWrapped(t(MAZE_INSTRUCTIONS), W / 2, 250, CAPTION_W, 34, age - 0.5, 0.012);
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
  // The guiding voice speaks in the octopus's colour, a quiet hint before the reveal.
  ctx.fillStyle = INK.octopus;
  const age = game.time - d.textAt;
  if (d.row === 0 || d.closing) {
    ctx.font = `400 40px ${DISPLAY}`;
    surfaceWrapped(t(d.text), W / 2, 225, CAPTION_W, 52, age, 0.022);
  } else {
    fitFont(t(d.text), "400", 64, DISPLAY, CAPTION_W);
    surfaceText(t(d.text), W / 2, 315, age, 0.022);
  }
  ctx.restore();
}

const ARROWS = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
export function drawChallenge() {
  const run = getRun();
  const ch = run.challenge;
  if (!ch) return;
  ctx.fillStyle = "rgba(0,0,10,0.65)";
  ctx.fillRect(scene.left, 0, scene.width, H);
  panel(W / 2 - 560, 240, 1120, 560, "255,208,112");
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
