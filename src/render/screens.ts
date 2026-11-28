import { BODY, DISPLAY, H, W } from "../game/constants.ts";
import {
  DIVE_BTN,
  RESET_BTN,
  RESET_NO,
  RESET_YES,
  choiceRect,
  shopFx,
  shopRect,
} from "../game/layout.ts";
import { IMG } from "../assets/sprites.ts";
import { META_DEFS, lvl, metaCost, progression } from "../game/progression.ts";
import { TITANIC_POWERS } from "../game/content.ts";
import { clamp01, easeOutBack, inRect, safeGradientOffset } from "../game/math.ts";
import { ctx } from "../platform/canvas.ts";
import { drawSprite } from "./sprites.ts";
import { game, getRun } from "../game/state.ts";
import { glow } from "./lighting.ts";
import { input } from "../platform/input.ts";
import { wrapText } from "./ui.ts";

export function drawChoice() {
  const run = getRun();
  const c = run.choiceFx;
  if (!c) return;
  const out = c.picked >= 0 ? clamp01((c.pt - 0.35) / 0.5) : 0;
  const inA = clamp01(c.t * 4) * (1 - out);
  ctx.fillStyle = `rgba(0,0,10,${0.7 * inA})`;
  ctx.fillRect(0, 0, W, H);

  // rotating god-rays
  ctx.save();
  ctx.translate(W / 2, 530);
  ctx.rotate(game.time * 0.25);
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
    let dy = (1 - appear) * 260 - h * 18 + Math.sin(game.time * 2.4 + i) * 6;
    let rot = (1 - appear) * (i - 1) * 0.3 + Math.sin(game.time * 1.7 + i * 2) * 0.012;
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
    const shim = safeGradientOffset((game.time * 0.7 + i * 0.3) % 1);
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
      y + 105 + Math.sin(game.time * 3 + i) * 5,
      110 + h * 14,
      Math.sin(game.time * 2 + i) * 0.08,
    );
    // sparkles
    for (let k = 0; k < 5; k++) {
      const ph = (game.time * 0.8 + k * 0.2 + i * 0.13) % 1;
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

export function drawTitleUI() {
  ctx.textAlign = "left";
  ctx.fillStyle = "#bff6ff";
  ctx.font = `110px ${DISPLAY}`;
  ctx.fillText("Abyssal Descent", 110, 190);
  ctx.font = `800 28px ${BODY}`;
  ctx.fillStyle = "#9cc8dc";
  ctx.fillText("Reach the floor of the Mariana Trench — 10,935 m.", 115, 250);
  ctx.fillText(`Best: ${progression.meta.best} m   ·   XP: ${progression.meta.xp}`, 115, 295);
  ctx.font = `800 23px ${BODY}`;
  ctx.fillStyle = progression.meta.anglerUnlocked ? "#ffd995" : "#a8cfe0";
  ctx.fillText(
    progression.meta.anglerUnlocked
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
    const afford = !maxed && progression.meta.xp >= metaCost(d.id);
    const pulse = fx.pulse;
    const s = 1 + fx.hover * 0.05 + Math.sin(pulse * Math.PI) * 0.12;
    const sx = Math.sin(game.time * 70) * fx.shake * 12;
    ctx.save();
    ctx.translate(
      r.x + r.w / 2 + sx,
      r.y + r.h / 2 - fx.hover * 8 + (afford ? Math.sin(game.time * 3 + i) * 2 : 0),
    );
    ctx.scale(s, s);
    ctx.rotate(Math.sin(pulse * Math.PI * 3) * 0.04 * pulse);
    const x = -r.w / 2;
    const y = -r.h / 2;
    // glow
    ctx.shadowColor = pulse > 0 ? "#ffd070" : afford ? "#ffcf6a" : "#3cf";
    ctx.shadowBlur =
      10 + fx.hover * 30 + pulse * 60 + (afford ? 8 + Math.sin(game.time * 4 + i) * 6 : 0);
    const g = ctx.createLinearGradient(x, y, x, y + r.h);
    g.addColorStop(0, `rgba(${12 + pulse * 80},${34 + pulse * 60},${60 + fx.hover * 20},0.92)`);
    g.addColorStop(1, "rgba(3,10,24,0.92)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, r.w, r.h, 22);
    ctx.fill();
    ctx.shadowBlur = 0;
    // shimmering border
    const shim = safeGradientOffset((game.time * 0.6 + i * 0.17) % 1);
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
  const s = 1 + game.diveHover * 0.06 + Math.sin(game.time * 3) * 0.02;
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  ctx.scale(s, s);
  ctx.shadowColor = "#6ef";
  ctx.shadowBlur = 20 + game.diveHover * 30 + Math.sin(game.time * 3) * 8;
  const bgr = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
  bgr.addColorStop(0, game.diveHover > 0.5 ? "#2a8fb0" : "#1a5a78");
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
  const overR = inRect(input.mouse, rb.x, rb.y, rb.w, rb.h);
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

  if (game.confirmReset) {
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
      const ov = inRect(input.mouse, btn.x, btn.y, btn.w, btn.h);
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

export function drawEnd() {
  const run = getRun();
  ctx.fillStyle = game.mode === "win" ? "rgba(0,20,30,0.75)" : "rgba(10,0,5,0.78)";
  ctx.fillRect(0, 0, W, H);
  if (game.mode === "dead" && run.cause.includes("devoured")) {
    drawSprite(IMG.beast, W / 2, 620, 900);
  }
  if ((run.cause && run.cause.includes("octopus")) || game.mode === "win") {
    ctx.globalAlpha = 0.35;
    drawSprite(IMG.octopus, W / 2, 700, 900);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = "center";
  ctx.fillStyle = game.mode === "win" ? "#9fffd0" : "#ff8090";
  ctx.font = `110px ${DISPLAY}`;
  ctx.fillText(
    game.mode === "win" ? "The octopus is impressed!" : "The deep claims you",
    W / 2,
    300,
  );
  ctx.fillStyle = "#e8f8ff";
  ctx.font = `800 36px ${BODY}`;
  if (game.mode === "dead") {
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
  ctx.fillText(`+${game.lastXp} XP`, W / 2, 520);
  ctx.font = `800 30px ${BODY}`;
  ctx.fillStyle = "#9cd";
  ctx.fillText("Press ENTER to upgrade and dive again", W / 2, 640);
}
