import { render } from "./render/render.ts";
import { updateOverlays } from "./platform/game-overlays.ts";
import { update } from "./game/simulation.ts";
import { game, getRun } from "./game/state.ts";
import { inSwarmRange } from "./platform/render-scale.ts";
import { updateRenderScale } from "./platform/canvas.ts";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/lora/latin-400.css";
import "@fontsource/lora/latin-700.css";
import "@fontsource/lora/latin-400-italic.css";
import "./platform/browser-defaults.css";
import "./platform/browser-defaults.ts";

let last: number | undefined;
function frame(now: number) {
  const dt = last === undefined ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  if (game.mode === "title" || (game.mode === "play" && !game.paused)) {
    updateRenderScale(
      dt,
      game.mode === "title" ? "title" : inSwarmRange(getRun()) ? "swarm" : "dive",
    );
  }
  updateOverlays();
  render();
  requestAnimationFrame(frame);
}

// Web fonts load lazily on first use, so the first frames would show a fallback face and
// cache its letter widths. Wait for them before drawing anything.
const FONTS = ["700 20px Cinzel", "400 20px Lora", "700 20px Lora", "italic 400 20px Lora"];
const FONT_WAIT_MS = 2500;
Promise.race([
  Promise.all(FONTS.map((font) => document.fonts.load(font))),
  new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS)),
])
  .catch(() => undefined)
  .then(() => requestAnimationFrame(frame));
