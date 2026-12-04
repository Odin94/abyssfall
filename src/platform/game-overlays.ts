import { unlockAudio } from "../assets/audio.ts";
import { loadImage } from "../assets/urls.ts";
import { beastGap } from "../game/beast.ts";
import { BOTTOM, CHALLENGE_AIR_LOSS, DARK_GAME_DEPTH, MAZE_DEPTH } from "../game/constants.ts";
import { MILESTONES, OCTO_SPEECH, TITANIC_POWERS, zoneAt } from "../game/content.ts";
import { RESET_BTN, RESET_NO, RESET_YES } from "../game/layout.ts";
import { MAZE_INSTRUCTIONS } from "../game/maze.ts";
import { META_DEFS, lvl, metaCost, progression } from "../game/progression.ts";
import { game, getRun } from "../game/state.ts";
import { language, number, t, toggleLanguage } from "../i18n/index.ts";
import {
  diary,
  milestoneDepth,
  mission,
  recordText,
  resultDetails,
  resultTitle,
  sightingText,
} from "../render/copy.ts";
import { gameContainer } from "./canvas.ts";
import { input } from "./input.ts";
import { arrows, createTouchControls } from "./touch-controls.ts";
import "./game-overlays.css";

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = "",
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  return el;
}

function setText(el: HTMLElement, text: string) {
  if (el.textContent !== text) el.textContent = text;
}

function button(text: string, className: string, action: () => void) {
  const el = element("button", className, text);
  el.type = "button";
  el.addEventListener("click", () => {
    unlockAudio();
    action();
  });
  return el;
}

function press(code: string) {
  return () => {
    input.pressed[code] = true;
  };
}

function tap(rect: typeof RESET_BTN) {
  return () => {
    input.clickPos = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  };
}

const languageButton = button("", "language-control", toggleLanguage);
const screen = element("section", "touch-screen");
const readout = element("div", "touch-readout");
const notice = element("div", "touch-notice");
const noticeTitle = element("strong", "notice-title");
const noticeText = element("span", "");
notice.append(noticeTitle, noticeText);
const controls = createTouchControls();
const touchFooter = element("div", "touch-footer");
touchFooter.append(controls.dock, notice);
gameContainer.append(languageButton, screen, readout, touchFooter);

function titleScreen() {
  const content = element("div", "touch-title");
  const hero = element("header", "touch-hero");
  hero.append(
    element("h1", "", "Abyssal Descent"),
    element("p", "", t(mission)),
    element("p", "game-record", recordText()),
    button(t("DIVE"), "game-action primary-action", press("Enter")),
  );
  const shop = element("div", "touch-shop");
  META_DEFS.forEach((upgrade, i) => {
    const level = lvl(upgrade.id);
    const cost = metaCost(upgrade.id);
    const maxed = level >= upgrade.max;
    const card = button("", "shop-card", press(`Digit${i + 1}`));
    card.disabled = maxed || progression.meta.xp < cost;
    const stats = element("span", "shop-stats");
    stats.append(
      element("span", "", `${level} / ${upgrade.max}`),
      element("strong", "", maxed ? t("MAXED") : t("{cost} XP", { cost })),
    );
    card.append(
      element("strong", "shop-name", t(upgrade.name)),
      element("span", "shop-desc", t(upgrade.desc)),
      stats,
    );
    shop.append(card);
  });
  const footer = element("footer", "touch-title-footer");
  footer.append(
    element("p", "game-diary", t(diary)),
    button(t("RESET PROGRESS"), "game-action reset-action", tap(RESET_BTN)),
  );
  content.append(hero, shop, footer);
  return content;
}

function panel(title: string, className = "") {
  const content = element("div", `touch-panel ${className}`);
  content.append(element("h2", "", title));
  return content;
}

function resetScreen() {
  const content = panel(t("Reset all progress?"), "touch-reset");
  const actions = element("div", "panel-actions");
  actions.append(
    button(t("CANCEL"), "game-action", tap(RESET_NO)),
    button(t("YES, RESET"), "game-action reset-action", tap(RESET_YES)),
  );
  content.append(
    element("p", "", t("All XP, upgrades and records will be permanently deleted.")),
    actions,
  );
  return content;
}

function choiceScreen() {
  const run = getRun();
  const content = panel(t("A Pearl of the Deep"), "touch-choice");
  const list = element("div", "choice-list");
  run.choices.forEach((power, i) => {
    const relic = TITANIC_POWERS.includes(power);
    const option = button("", relic ? "choice-card relic" : "choice-card", press(`Digit${i + 1}`));
    const picked = run.choiceFx?.picked ?? -1;
    option.disabled = picked >= 0;
    option.classList.toggle("picked", picked === i);
    const pearl = loadImage("pearl.webp");
    pearl.className = "choice-pearl";
    pearl.alt = "";
    const copy = element("span", "choice-copy");
    if (relic) copy.append(element("small", "", t("✦ TITANIC RELIC ✦")));
    copy.append(element("strong", "", t(power.name)), element("span", "", t(power.desc)));
    option.append(pearl, copy);
    list.append(option);
  });
  content.append(element("p", "", t("Choose a gift")), list);
  return content;
}

function quizScreen() {
  const quiz = getRun().quiz!;
  if (quiz.stage === "speech") {
    const content = panel(t("🐙 THE GIANT OCTOPUS"), "touch-quiz");
    const octopus = loadImage("giant-octopus.webp");
    octopus.className = "quiz-octopus";
    octopus.alt = "";
    content.prepend(octopus);
    content.append(
      element("p", "quiz-speech", t(OCTO_SPEECH[quiz.page])),
      button(t("Continue"), "game-action primary-action", press("Enter")),
    );
    return content;
  }

  const question = quiz.questions[quiz.qi];
  const content = panel(t(question.q), "touch-quiz");
  content.prepend(
    element(
      "p",
      "question-number",
      t("QUESTION {number} / {total}", { number: quiz.qi + 1, total: quiz.questions.length }),
    ),
  );
  const answers = element("div", "quiz-answers");
  question.opts.forEach((option, i) => {
    const answer = button(t(option), "game-action", press(`Digit${i + 1}`));
    answer.disabled = quiz.picked >= 0;
    if (quiz.picked === i) answer.classList.add(i === question.c ? "correct" : "incorrect");
    answers.append(answer);
  });
  content.append(answers);
  return content;
}

let challengeTime: HTMLElement | undefined;
let sequence: HTMLElement | undefined;
function challengeScreen() {
  const challenge = getRun().challenge!;
  const content = panel(t(challenge.def.title), "touch-challenge");
  challengeTime = element("p", "challenge-time");
  content.append(challengeTime);
  if ("riddle" in challenge) {
    const answers = element("div", "quiz-answers");
    challenge.riddle.a.forEach((option, i) => {
      answers.append(button(t(option), "game-action", press(`Digit${i + 1}`)));
    });
    content.append(element("h3", "", t(challenge.riddle.q)), answers);
  } else {
    content.append(element("p", "", t("Tentacles grip you! Press the arrows in order:")));
    sequence = element("div", "challenge-sequence");
    for (const key of challenge.seq) sequence.append(element("span", "", arrows[key]));
    content.append(sequence);
  }
  return content;
}

function resultScreen() {
  const content = panel(resultTitle(), "touch-result");
  content.append(
    element("p", "", resultDetails(getRun())),
    element("p", "result-xp", t("{cost} XP", { cost: "+" + number(game.lastXp) })),
    button(t("Return to title"), "game-action primary-action", press("Enter")),
  );
  return content;
}

const depth = element("strong", "readout-depth");
const zone = element("span", "readout-zone");
const upcoming = element("span", "readout-upcoming");
const status = element("div", "readout-status");
const airLabel = element("span", "");
const distLabel = element("span", "");
const beastDistance = element("span", "readout-beast-distance");
const air = element("progress", "readout-air");
const dist = element("progress", "readout-disturbance");
const depthProgress = element("progress", "readout-progress");
depthProgress.max = BOTTOM;
depthProgress.setAttribute("aria-hidden", "true");
air.max = 1;
dist.max = 100;
const airMetric = element("label", "readout-metric");
const distMetric = element("label", "readout-metric");
airMetric.append(airLabel, air);
distMetric.append(distLabel, dist);
status.append(airMetric, distMetric);
const depthLine = element("div", "readout-depth-line");
depthLine.append(depth, zone);
readout.append(depthLine, depthProgress, status, upcoming, beastDistance);

function updateReadout() {
  const run = getRun();
  setText(depth, number(Math.floor(run.depth)) + " m");
  setText(zone, t(zoneAt(run.depth).name));
  depthProgress.value = run.depth;
  air.value = Math.max(0, run.air / run.maxAir);
  air.classList.toggle("low", run.air < 25);
  dist.value = run.dist;
  dist.classList.toggle("high", run.dist > 70);
  setText(airLabel, t("AIR"));
  setText(distLabel, t(run.beast ? "DISTURBANCE · AWAKE" : "DISTURBANCE"));
  beastDistance.hidden = !run.beast;
  if (run.beast) {
    setText(
      beastDistance,
      t("{gap} m below you", { gap: number(Math.round(beastGap(run.beast, run.depth))) }),
    );
  }

  const next = MILESTONES[run.msIndex];
  const trial =
    !run.darkDone && run.depth < DARK_GAME_DEPTH
      ? DARK_GAME_DEPTH
      : !run.mazeDone && run.depth < MAZE_DEPTH
        ? MAZE_DEPTH
        : null;
  setText(
    upcoming,
    trial && (!next || trial < next.d)
      ? t("Ahead: {title} · {depth}", {
          title: t(trial === DARK_GAME_DEPTH ? "Darkness trial" : "Comb Jelly Swarm"),
          depth: number(trial) + " m",
        })
      : next
        ? t("Next: {title} · {depth}", { title: t(next.title), depth: milestoneDepth(next) })
        : "",
  );

  let heading = "";
  let detail = "";
  if (run.dark && run.dark.textT > 0) {
    heading = t(run.dark.text);
  } else if (run.maze && run.maze.textT > 0) {
    heading = t("Comb Jelly Swarm");
    detail = t(MAZE_INSTRUCTIONS);
  } else if (run.narration) {
    const m = run.narration.m;
    heading = `${t(m.title)} · ${milestoneDepth(m)}`;
    detail = m.facts.map((fact) => t(fact)).join(" ");
  } else if (run.boss) {
    heading = t("{title} — survive {seconds} s", {
      title: t(run.boss.title),
      seconds: Math.ceil(run.boss.t),
    });
  } else if (run.fact) {
    heading = t("NEW SIGHTING");
    detail = sightingText(run.fact.id);
  } else if (run.depth < 150) {
    detail = t("Hold an arrow to steer. Tap Dash for a burst of speed.");
  }
  notice.hidden = !heading && !detail;
  setText(noticeTitle, heading);
  setText(noticeText, detail);
}

let displayedScreen = "";
let displayedLanguage: string;
let displayedMode: string;
let displayedTouch: boolean;

export function updateOverlays() {
  const { mode, run } = game;
  if (displayedMode !== mode) {
    displayedMode = mode;
    gameContainer.dataset.mode = mode;
  }
  if (displayedTouch !== input.touch) {
    displayedTouch = input.touch;
    gameContainer.toggleAttribute("data-touch", input.touch);
  }
  if (displayedLanguage !== language) {
    displayedLanguage = language;
    languageButton.textContent = language === "en" ? "Deutsch" : "English";
    languageButton.lang = language === "en" ? "de" : "en";
    languageButton.setAttribute("aria-label", t("Switch to German"));
    controls.translate();
  }
  languageButton.hidden = mode !== "title" || game.confirmReset;
  const playing = input.touch && mode === "play";
  const challenge = mode === "challenge" ? run?.challenge : null;
  controls.show(
    playing ? "play" : input.touch && challenge && "seq" in challenge ? "arrows" : null,
  );
  readout.hidden = !playing;
  if (playing && run) {
    updateReadout();
    controls.updateDash(run.dashT, run.dashCd);
  } else {
    notice.hidden = true;
  }

  const hasScreen = input.touch && mode !== "intro" && mode !== "play";
  screen.hidden = !hasScreen;
  const quiz = run?.quiz;
  const key = hasScreen
    ? JSON.stringify([
        mode,
        language,
        game.confirmReset,
        progression.meta,
        run?.choiceFx?.picked,
        quiz?.stage,
        quiz?.page,
        quiz?.qi,
        quiz?.picked,
      ])
    : "";
  if (key !== displayedScreen) {
    displayedScreen = key;
    const scroll = screen.scrollTop;
    const content = !hasScreen
      ? null
      : mode === "title"
        ? game.confirmReset
          ? resetScreen()
          : titleScreen()
        : mode === "choice"
          ? choiceScreen()
          : mode === "quiz"
            ? quizScreen()
            : mode === "challenge"
              ? challengeScreen()
              : resultScreen();
    screen.classList.toggle("title-screen", mode === "title" && !game.confirmReset);
    screen.classList.toggle("arrow-challenge", !!challenge && "seq" in challenge);
    screen.replaceChildren(...(content ? [content] : []));
    if (content?.className === "touch-title") screen.scrollTop = scroll;
  }
  if (input.touch && challenge && challengeTime) {
    setText(
      challengeTime,
      t("Time: {seconds} s   ·   failure costs {air} air", {
        seconds: Math.max(0, Math.ceil(challenge.t)),
        air: CHALLENGE_AIR_LOSS,
      }),
    );
    if ("pos" in challenge && sequence) {
      Array.from(sequence.children).forEach((arrow, i) => {
        arrow.classList.toggle("done", i < challenge.pos);
        arrow.classList.toggle("current", i === challenge.pos);
      });
    }
  }
}
