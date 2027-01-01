import { BODY, DISPLAY, H, W } from "../game/constants.ts";
import { eventMenuRect, quizStyleRect } from "../game/layout.ts";
import { inRect } from "../game/math.ts";
import { PRACTICE } from "../game/practice.ts";
import { QUIZ_STYLES, QUIZ_STYLE_NAMES, settings } from "../game/settings.ts";
import { number, t } from "../i18n/index.ts";
import { ctx } from "../platform/canvas.ts";
import { scene } from "./visibility.ts";
import { input } from "../platform/input.ts";
import { INK, trackedText } from "./text.ts";
import { panel } from "./ui.ts";

// The title cheat menu, opened by typing "jelly".
export function drawEventMenu() {
  ctx.save();
  ctx.fillStyle = "rgba(1,4,10,0.95)";
  ctx.fillRect(scene.left, 0, scene.width, H);
  ctx.textAlign = "center";
  ctx.fillStyle = INK.bone;
  ctx.font = `700 52px ${DISPLAY}`;
  ctx.fillText(t("Event shortcuts"), W / 2, 170);
  ctx.fillStyle = INK.muted;
  ctx.font = `400 24px ${BODY}`;
  ctx.fillText(
    t("Jump straight into one event. Clearing or losing it takes you back to the title. No XP."),
    W / 2,
    215,
  );
  PRACTICE.forEach((p, i) => {
    const r = eventMenuRect(i);
    const over = inRect(input.mouse, r.x, r.y, r.w, r.h);
    panel(r.x, r.y, r.w, r.h, over ? "230,240,250" : "150,225,240");
    if (over) {
      ctx.fillStyle = "rgba(200,230,245,0.08)";
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 18);
      ctx.fill();
    }
    ctx.textAlign = "left";
    ctx.fillStyle = INK.bone;
    ctx.font = `700 30px ${BODY}`;
    ctx.fillText(t(p.title), r.x + 32, r.y + r.h / 2 + 10);
    ctx.textAlign = "right";
    ctx.fillStyle = INK.faint;
    ctx.font = `700 24px ${DISPLAY}`;
    ctx.fillText(`${number(p.depth)} m`, r.x + r.w - 32, r.y + r.h / 2 + 9);
  });
  const rows = PRACTICE.length;
  const first = quizStyleRect(0, rows);
  ctx.textAlign = "left";
  ctx.fillStyle = INK.muted;
  ctx.font = `700 20px ${DISPLAY}`;
  trackedText(t("QUIZ STYLE"), first.x, first.y - 14, 4);
  QUIZ_STYLES.forEach((style, i) => {
    const r = quizStyleRect(i, rows);
    const on = settings.quizStyle === style;
    const over = inRect(input.mouse, r.x, r.y, r.w, r.h);
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2);
    if (on) {
      ctx.fillStyle = "#cfeaf1";
      ctx.fill();
    } else {
      ctx.strokeStyle = over ? "rgba(220,235,245,0.7)" : "rgba(200,225,240,0.3)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = on ? "#061520" : "rgba(214,232,244,0.85)";
    ctx.font = `700 26px ${BODY}`;
    ctx.fillText(t(QUIZ_STYLE_NAMES[style]), r.x + r.w / 2, r.y + r.h / 2 + 9);
  });
  ctx.textAlign = "center";
  ctx.fillStyle = INK.faint;
  ctx.font = `700 18px ${DISPLAY}`;
  trackedText(t("ESC TO CLOSE · TYPE “JELLY” AGAIN TO HIDE"), W / 2, H - 60, 4);
  ctx.restore();
}
