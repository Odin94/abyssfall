import { unlockAudio } from "../assets/audio.ts";
import type { Arrow } from "../game/types.ts";
import { number, t } from "../i18n/index.ts";
import { clearTouch, holdTouch, input, releaseTouch } from "./input.ts";

export const arrows = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
} satisfies Record<Arrow, string>;

export function createTouchControls() {
  const dock = document.createElement("div");
  dock.className = "touch-controls";
  dock.setAttribute("role", "group");
  const directions = document.createElement("div");
  directions.className = "touch-directions";
  dock.append(directions);

  function control(parent: HTMLElement, code: string, text: string) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "touch-control";
    button.textContent = text;
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      unlockAudio();
      button.setPointerCapture(event.pointerId);
      holdTouch(event.pointerId, code);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      button.addEventListener(type, (event) => releaseTouch(event.pointerId));
    }
    button.addEventListener("click", (event) => {
      if (event.detail === 0) {
        unlockAudio();
        input.pressed[code] = true;
      }
    });
    parent.append(button);
    return button;
  }

  const left = control(directions, "ArrowLeft", arrows.ArrowLeft);
  const right = control(directions, "ArrowRight", arrows.ArrowRight);
  const up = control(directions, "ArrowUp", arrows.ArrowUp);
  const down = control(directions, "ArrowDown", arrows.ArrowDown);
  const dash = control(dock, "Space", "");
  dash.classList.add("touch-dash");
  const dashLabel = document.createElement("span");
  const dashStatus = document.createElement("small");
  dash.append(dashLabel, dashStatus);

  let mode: "play" | "arrows" | null = null;
  let lastStatus = "";
  function show(next: typeof mode) {
    if (next === mode) return;
    mode = next;
    clearTouch();
    dock.hidden = !mode;
    up.hidden = mode !== "arrows";
    down.hidden = mode !== "arrows";
    dash.hidden = mode !== "play";
  }
  dock.hidden = true;

  function translate() {
    dock.setAttribute("aria-label", t("Game controls"));
    left.setAttribute("aria-label", t("Move left"));
    right.setAttribute("aria-label", t("Move right"));
    up.setAttribute("aria-label", t("Up"));
    down.setAttribute("aria-label", t("Down"));
    dash.setAttribute("aria-label", t("Dash"));
    dashLabel.textContent = t("DASH");
  }

  function updateDash(remaining: number, cooldown: number) {
    const status = remaining > 0 ? number(Math.ceil(remaining * 10) / 10) + " s" : t("Ready");
    if (status !== lastStatus) {
      dashStatus.textContent = status;
      lastStatus = status;
    }
    dash.classList.toggle("ready", remaining <= 0);
    dash.style.setProperty("--dash-charge", String(Math.max(0, 1 - remaining / cooldown)));
  }

  return { dock, show, translate, updateDash };
}
