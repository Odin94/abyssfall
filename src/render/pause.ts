import { BODY, DISPLAY, H, W } from "../game/constants.ts";
import { zoneAt } from "../game/content.ts";
import { PAUSE_END_BTN, PAUSE_RESUME_BTN } from "../game/layout.ts";
import { inRect } from "../game/math.ts";
import { game } from "../game/state.ts";
import { number, t } from "../i18n/index.ts";
import { ctx } from "../platform/canvas.ts";
import { scene } from "./visibility.ts";
import { input } from "../platform/input.ts";
import { INK, trackedText } from "./text.ts";

export function drawPause() {
  ctx.save();
  ctx.fillStyle = "rgba(1,4,10,0.78)";
  ctx.fillRect(scene.left, 0, scene.width, H);
  ctx.textAlign = "center";
  ctx.fillStyle = INK.bone;
  ctx.font = `700 84px ${DISPLAY}`;
  ctx.fillText(t("Paused"), W / 2, 430);
  const run = game.run;
  if (run && game.mode !== "intro") {
    ctx.fillStyle = INK.muted;
    ctx.font = `400 28px ${BODY}`;
    ctx.fillText(`${number(Math.floor(run.depth))} m · ${t(zoneAt(run.depth).name)}`, W / 2, 494);
  }
  const r = PAUSE_RESUME_BTN;
  const overR = inRect(input.mouse, r.x, r.y, r.w, r.h);
  ctx.fillStyle = overR ? "#f2fbfd" : "#cfeaf1";
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2);
  ctx.fill();
  ctx.fillStyle = "#061520";
  ctx.font = `700 24px ${DISPLAY}`;
  trackedText(t("RESUME"), r.x + r.w / 2, r.y + r.h / 2 + 9, 3);
  const e = PAUSE_END_BTN;
  const overE = inRect(input.mouse, e.x, e.y, e.w, e.h);
  ctx.strokeStyle = overE ? INK.danger : "rgba(255,90,104,0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(e.x, e.y, e.w, e.h, e.h / 2);
  ctx.stroke();
  ctx.fillStyle = overE ? "#ffd6da" : "rgba(255,200,206,0.85)";
  trackedText(t("END DIVE"), e.x + e.w / 2, e.y + e.h / 2 + 9, 3);
  ctx.fillStyle = INK.faint;
  ctx.font = `700 18px ${DISPLAY}`;
  trackedText(t("ESC TO RESUME"), W / 2, 760, 5);
  ctx.restore();
}
