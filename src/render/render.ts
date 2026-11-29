import { CAM_END, H, INTRO_END, JUMP_END, W } from "../game/constants.ts";
import { canvas, ctx, landscape, viewport } from "../platform/canvas.ts";
import { drawBeastWorld, drawFrost, drawWalls, drawWorld } from "./world.ts";
import { drawBoss, drawEntities, drawPlayer } from "./creatures.ts";
import { drawChallenge, drawDarkGame, drawMazeText, drawQuiz } from "./minigames.ts";
import { drawChoice, drawEnd } from "./screens.ts";
import { drawDarkness } from "./lighting.ts";
import { drawBeastCam, drawHud, drawLetterboxBeastCam, drawNarration } from "./hud.ts";
import { drawIntro, drawTitle } from "./surface.ts";
import { drawParticles } from "./effects.ts";
import { input } from "../platform/input.ts";
import { game, getRun } from "../game/state.ts";

export function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = input.touch ? "#061120" : "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(viewport.viewScale, 0, 0, viewport.viewScale, viewport.offX, viewport.offY);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.clip();
  if (game.mode === "title") {
    drawTitle();
    drawParticles();
    ctx.restore();
    return;
  }
  if (game.mode === "intro") {
    if (game.shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * 24 * game.shake,
        (Math.random() - 0.5) * 24 * game.shake,
      );
    }
    drawIntro();
    ctx.save();
    const t = Math.min(1, Math.max(0, (game.introT - JUMP_END) / (INTRO_END - JUMP_END)));
    const e = t * t * (3 - 2 * t);
    ctx.translate(0, -e * CAM_END);
    drawParticles();
    ctx.restore();
    ctx.restore();
    return;
  }
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * 24 * game.shake, (Math.random() - 0.5) * 24 * game.shake);
  }
  const run = getRun();
  drawWorld();
  drawEntities();
  if (run.boss) {
    drawBoss(run.boss);
  }
  drawPlayer();
  drawWalls();
  drawDarkness();
  drawFrost();
  drawBeastWorld();
  drawParticles();
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255,40,40,${game.flash * 0.5})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (input.touch) {
    ctx.restore();
    const showBeast = run.beast && game.mode === "play";
    if (showBeast && !landscape.matches) drawBeastCam();
    ctx.restore();
    if (showBeast && landscape.matches) drawLetterboxBeastCam();
    return;
  }
  if (run.narration) {
    drawNarration(run.narration);
  }
  drawDarkGame();
  drawMazeText();
  const hudT = Math.min(1, Math.max(0, ((run.age || 0) - 0.6) / 2.5));
  ctx.globalAlpha = hudT * hudT * (3 - 2 * hudT);
  drawHud();
  ctx.globalAlpha = 1;
  if (game.mode === "choice") {
    drawChoice();
    drawParticles();
  } else if (game.mode === "challenge") {
    drawChallenge();
  } else if (game.mode === "quiz") {
    drawQuiz();
    drawParticles();
  } else if (game.mode === "dead" || game.mode === "win") {
    drawEnd();
  }
  ctx.restore();
  ctx.restore();
}
