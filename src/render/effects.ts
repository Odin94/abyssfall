import { DISPLAY } from "../game/constants.ts";
import { ctx } from "../platform/canvas.ts";
import { game } from "../game/state.ts";

export function drawParticles() {
  for (const p of game.particles) {
    ctx.fillStyle = `rgba(${p.color},${p.life / p.max})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = "center";
  for (const p of game.pops) {
    const e = 1 - (1 - p.t) ** 3;
    ctx.globalAlpha = 1 - p.t;
    ctx.font = `44px ${DISPLAY}`;
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y - e * 90);
    ctx.globalAlpha = 1;
  }
}
