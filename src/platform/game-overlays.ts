import { unlockAudio } from "../assets/audio.ts";
import { loadImage } from "../assets/urls.ts";
import { beastGap } from "../game/beast.ts";
import { activeExtra } from "../events/index.ts";
import { BOTTOM, CHALLENGE_AIR_LOSS } from "../game/constants.ts";
import { MILESTONES, TITANIC_POWERS, ZONES, zoneAt } from "../game/content.ts";
import { sequenceOver, toTitle } from "../game/ending.ts";
import { PRACTICE, startPractice } from "../game/practice.ts";
import { SCHEDULE, upcomingEvent } from "../game/schedule.ts";
import { QUIZ_STYLES, QUIZ_STYLE_NAMES, setQuizStyle, settings } from "../game/settings.ts";
import { endDive, setPaused } from "../game/simulation.ts";
import { RESET_BTN, RESET_NO, RESET_YES } from "../game/layout.ts";
import { MAZE_INSTRUCTIONS } from "../game/maze.ts";
import { META_DEFS, lvl, metaCost, progression } from "../game/progression.ts";
import { game, getRun } from "../game/state.ts";
import { language, number, t, toggleLanguage } from "../i18n/index.ts";
import {
  diary,
  milestoneDepth,
  mission,
  quizDialogue,
  recordLine,
  recordText,
  resultDetails,
  resultEpitaph,
  resultEyebrow,
  resultRows,
  resultTitle,
  sightingText,
  sightingsLine,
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
const pauseButton = button("", "pause-control", () => setPaused(true));
const screen = element("section", "touch-screen");
const readout = element("div", "touch-readout");
const notice = element("div", "touch-notice");
const noticeTitle = element("strong", "notice-title");
const noticeText = element("span", "");
notice.append(noticeTitle, noticeText);
const sighting = element("div", "touch-notice touch-sighting");
const sightingTitle = element("strong", "notice-title");
const sightingDetail = element("span", "");
sighting.append(sightingTitle, sightingDetail);
const controls = createTouchControls();
const touchFooter = element("div", "touch-footer");
touchFooter.append(controls.dock, notice, sighting);
gameContainer.append(languageButton, pauseButton, screen, readout, touchFooter);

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
  if (run.fact) {
    const fact = element("p", "touch-sighting");
    fact.append(element("strong", "notice-title", t("NEW SIGHTING")), sightingText(run.fact.id));
    content.append(fact);
  }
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
    const content = element("div", "touch-panel touch-quiz");
    const octopus = loadImage("giant-octopus.webp");
    octopus.className = "quiz-octopus";
    octopus.alt = "";
    content.append(
      octopus,
      element("p", "quiz-speech", quizDialogue(quiz)),
      button(t("Continue"), "game-action primary-action", press("Enter")),
    );
    return content;
  }

  const question = quiz.questions[quiz.qi];
  const judged = quiz.stage === "answer";
  const content = element("div", `touch-panel touch-quiz quiz-${quiz.style}`);
  content.classList.toggle("judged", judged);
  const octopus = loadImage("giant-octopus.webp");
  octopus.className = "quiz-octopus";
  octopus.alt = "";
  content.append(octopus, element("h2", "quiz-question", t(question.q)));
  const answers = element("div", "quiz-answers");
  question.opts.forEach((option, i) => {
    const answer = button("", "quiz-plate", press(`Digit${i + 1}`));
    answer.append(element("span", "quiz-key", String(i + 1)), element("span", "", t(option)));
    answer.disabled = quiz.picked >= 0;
    if (judged) {
      answer.classList.add(i === question.c ? "correct" : i === quiz.picked ? "incorrect" : "dim");
    } else if (quiz.picked === i) {
      answer.classList.add(i === question.c ? "correct" : "incorrect");
    }
    answers.append(answer);
  });
  content.append(answers);
  if (judged) {
    content.append(
      element("p", "quiz-verdict", quizDialogue(quiz)),
      button(t("Face her judgement"), "game-action primary-action", press("Enter")),
    );
  }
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

// The trench gauge of the dive log, laid out across the page.
function resultGauge(run: ReturnType<typeof getRun>) {
  const gauge = element("div", "result-gauge");
  const bar = element("div", "gauge-bar");
  ZONES.forEach((zone, i) => {
    const segment = element("span", "gauge-zone");
    segment.style.flexGrow = String((ZONES[i + 1]?.d ?? BOTTOM) - zone.d);
    segment.title = t(zone.name);
    bar.append(segment);
  });
  const marker = (depth: number, className: string) => {
    const dot = element("span", className);
    dot.style.left = `${(Math.min(BOTTOM, depth) / BOTTOM) * 100}%`;
    bar.append(dot);
  };
  if (run.prevBest > 0 && !run.practice) marker(run.prevBest, "gauge-best");
  marker(run.depth, "gauge-here");
  const ends = element("div", "gauge-ends");
  ends.append(element("span", "", "0 m"), element("span", "", number(BOTTOM) + " m"));
  const events = element("ul", "gauge-events");
  for (const e of SCHEDULE) {
    if (run.practice && run.practice !== e.id) continue;
    const done = e.done(run);
    const item = element(
      "li",
      done ? "done" : "",
      `${number(e.depth)} m · ${t(e.title)}${done ? " ✓" : ""}`,
    );
    events.append(item);
  }
  gauge.append(bar, ends, events);
  return gauge;
}

function resultScreen() {
  const run = getRun();
  const content = element("div", "touch-panel touch-result");
  content.classList.toggle("win", game.mode === "win");
  content.append(
    element("p", "result-eyebrow", resultEyebrow(run)),
    element("h2", "", resultTitle()),
    element("p", "result-epitaph", resultEpitaph(run)),
  );
  const details = resultDetails(run);
  if (details) content.append(element("p", "result-details", details));
  content.append(resultGauge(run));
  const rows = resultRows(run);
  if (rows.length) {
    const list = element("dl", "result-rows");
    for (const row of [...rows, { label: t("Total"), xp: game.lastXp }]) {
      list.append(element("dt", "", row.label), element("dd", "", "+" + number(row.xp)));
    }
    content.append(list);
  }
  content.append(
    element("p", "result-record", recordLine(run)),
    element("p", "result-sightings", sightingsLine(run)),
  );
  const actions = element("div", "panel-actions");
  actions.append(button(t("Back to title"), "game-action primary-action", toTitle));
  content.append(actions);
  return content;
}

function pauseScreen() {
  const content = panel(t("Paused"), "touch-pause");
  const run = game.run;
  if (run && game.mode !== "intro") {
    content.append(
      element("p", "", `${number(Math.floor(run.depth))} m · ${t(zoneAt(run.depth).name)}`),
    );
  }
  const actions = element("div", "panel-actions");
  actions.append(
    button(t("Resume"), "game-action primary-action", () => setPaused(false)),
    button(t("End dive"), "game-action reset-action", endDive),
  );
  content.append(actions);
  return content;
}

function eventMenuScreen() {
  const content = panel(t("Event shortcuts"), "touch-events");
  content.append(
    element(
      "p",
      "",
      t("Jump straight into one event. Clearing or losing it takes you back to the title. No XP."),
    ),
  );
  const list = element("div", "event-list");
  for (const p of PRACTICE) {
    const item = button("", "game-action event-item", () => startPractice(p.id));
    item.append(element("span", "", t(p.title)), element("small", "", `${number(p.depth)} m`));
    list.append(item);
  }
  const styles = element("div", "quiz-styles");
  for (const style of QUIZ_STYLES) {
    const option = button(t(QUIZ_STYLE_NAMES[style]), "game-action", () => setQuizStyle(style));
    option.classList.toggle("selected", settings.quizStyle === style);
    styles.append(option);
  }
  const close = button(t("Close"), "game-action", () => {
    game.eventMenu = false;
  });
  content.append(list, element("h3", "", t("Quiz style")), styles, close);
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
  const trial = upcomingEvent(run);
  setText(
    upcoming,
    trial && (!next || trial.depth < next.d)
      ? t("Ahead: {title} · {depth}", {
          title: t(trial.title),
          depth: number(trial.depth) + " m",
        })
      : next
        ? t("Next: {title} · {depth}", { title: t(next.title), depth: milestoneDepth(next) })
        : "",
  );

  let heading = "";
  let detail = "";
  const extraNotice = activeExtra(run)?.notice?.(run);
  if (extraNotice) {
    heading = extraNotice.heading;
    detail = extraNotice.detail;
  } else if (run.dark && run.dark.textT > 0) {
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
  } else if (run.depth < 150 && !run.fact) {
    detail = t("Hold an arrow to steer. Tap Dash for a burst of speed.");
  }
  sighting.hidden = !run.fact;
  if (run.fact) {
    setText(sightingTitle, t("NEW SIGHTING"));
    setText(sightingDetail, sightingText(run.fact.id));
  }
  notice.classList.toggle("with-sighting", !!run.fact);
  notice.classList.toggle("event-notice", !!run.activeEvent);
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
  languageButton.hidden = mode !== "title" || game.confirmReset || game.eventMenu;
  const paused = game.paused;
  const playing = input.touch && mode === "play" && !paused;
  const challenge = mode === "challenge" ? run?.challenge : null;
  const swimQuiz = mode === "quiz" && run?.quiz?.style === "swim" && run.quiz.stage === "question";
  pauseButton.hidden =
    !input.touch || paused || !["play", "quiz", "choice", "challenge"].includes(mode);
  pauseButton.classList.toggle("in-play", playing);
  pauseButton.setAttribute("aria-label", t("Pause"));
  setText(pauseButton, "II");
  controls.show(
    playing
      ? "play"
      : input.touch && !paused && ((challenge && "seq" in challenge) || swimQuiz)
        ? "arrows"
        : null,
  );
  readout.hidden = !playing;
  if (playing && run) {
    updateReadout();
    controls.updateDash(run.dashT, run.dashCd);
  } else {
    notice.hidden = true;
    sighting.hidden = true;
  }

  const ending = mode === "dead" || mode === "win";
  const hasScreen =
    input.touch &&
    (paused ||
      (mode !== "intro" &&
        mode !== "play" &&
        !(ending && !sequenceOver()) &&
        !(mode === "quiz" && run?.quiz?.style === "swim" && run.quiz.stage === "question")));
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
        quiz?.style,
        paused,
        game.eventMenu,
        settings.quizStyle,
        ending && sequenceOver(),
      ])
    : "";
  if (key !== displayedScreen) {
    displayedScreen = key;
    const scroll = screen.scrollTop;
    const content = !hasScreen
      ? null
      : paused
        ? pauseScreen()
        : mode === "title"
          ? game.confirmReset
            ? resetScreen()
            : game.eventMenu
              ? eventMenuScreen()
              : titleScreen()
          : mode === "choice"
            ? choiceScreen()
            : mode === "quiz"
              ? quizScreen()
              : mode === "challenge"
                ? challengeScreen()
                : resultScreen();
    screen.classList.toggle(
      "title-screen",
      mode === "title" && !game.confirmReset && !game.eventMenu && !paused,
    );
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
