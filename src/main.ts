import { render } from "./render/render.ts";
import { updateOverlays } from "./platform/game-overlays.ts";
import { update } from "./game/simulation.ts";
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
  updateOverlays();
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
