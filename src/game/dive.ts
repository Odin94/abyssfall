import { t } from "../i18n/index.ts";
import { playSfx, playVoice } from "../assets/audio.ts";
import { held, hit } from "../platform/input.ts";
import { ANIMAL_DEFS } from "./animals.ts";
import { advanceBeast } from "./beast.ts";
import { BOTTOM, DARK_GAME_DEPTH, H, MAZE_DEPTH, PLAYER_Y, PX, W } from "./constants.ts";
import { MILESTONES } from "./content.ts";
import { burst, pop } from "./effects.ts";
import { retain } from "./math.ts";
import { startMaze, touchesMazeJelly, updateMaze } from "./maze.ts";
import { startDarkGame, startQuiz, updateDarkGame } from "./minigames.ts";
import { progression, saveMeta } from "./progression.ts";
import { wallInset } from "./rules.ts";
import { damage, die, disturb, openChoice } from "./run-events.ts";
import { updateExtraEvents } from "../events/index.ts";
import {
  animalRunningOut,
  depthRateMul,
  inSafeLookahead,
  spawnEntity,
  spawnPickup,
} from "./spawning.ts";
import { game, getRun } from "./state.ts";
import type { Entity, Run } from "./types.ts";

export function updatePlay(dt: number) {
  const r = getRun();
  const bossOn = !!r.boss;
  const narr = r.narration;
  const extra = !!r.activeEvent;

  // being eaten: freeze everything else
  if (r.beast && r.beast.eat >= 0) {
    r.beast.eat += dt;
    game.shake = Math.max(game.shake, 1.2);
    if (r.beast.eat >= 0.75) {
      game.shake = 2;
      die("were devoured by the thing at the bottom", "beast");
    }
    return;
  }

  // movement
  let ax = 0;
  if (held("KeyA") || held("ArrowLeft")) {
    ax -= 1;
  }
  if (held("KeyD") || held("ArrowRight")) {
    ax += 1;
  }
  if (ax !== 0) {
    r.facing = ax;
  }
  r.vx += ax * 2600 * r.move * dt;
  r.vx *= Math.pow(0.02, dt);
  r.dashT -= dt;
  if ((hit("Space") || hit("ShiftLeft") || hit("ShiftRight")) && r.dashT <= 0) {
    r.dashT = r.dashCd;
    r.dashing = 0.25;
    r.vx = r.facing * 1500 * r.move;
    if (!r.maze) r.inv = Math.max(r.inv, 0.3);
    playSfx("dash");
    burst(r.x, PLAYER_Y, "200,240,255", 12, 150);
    for (const e of game.entities) {
      if ((e.type === "jelly" || e.type === "eel") && Math.hypot(e.x - r.x, e.y - PLAYER_Y) < 260) {
        disturb(6);
      }
    }
  }
  r.dashing -= dt;
  r.x += r.vx * dt;
  const inset = Math.max(0, wallInset(r.depth));
  if (r.x < inset + 40) {
    r.x = inset + 40;
    r.vx = 0;
  }
  if (r.x > W - inset - 40) {
    r.x = W - inset - 40;
    r.vx = 0;
  }
  r.age += dt;
  r.inv -= dt;
  r.hurt = Math.max(0, r.hurt - dt);

  // sinking
  const sinkMs = bossOn || r.atBottom ? 0 : r.sink;
  // The depth counter holds still during cinematic banners and the jelly maze.
  if (!narr && !r.maze && !extra) {
    r.depth = Math.min(BOTTOM, r.depth + sinkMs * depthRateMul(r.depth) * dt);
  }
  // XP accrues with time spent diving, at a rate that grows with depth
  r.timeXp += 2.2 * (1 + r.depth / 2000) * dt;
  const scroll = sinkMs * PX;
  r.wallOff += scroll * dt;
  // No air loss during cinematic zone banners
  if (!narr && !r.dark && !r.maze && !extra) {
    r.air -= r.drain * dt;
  }
  if (r.air <= 0) {
    r.air = 0;
    die("ran out of air");
    return;
  }
  r.dist = Math.max(0, r.dist - (r.beast ? 0 : 1.5 * dt));

  // milestones (cinematic safe spaces)
  if (!narr && r.msIndex < MILESTONES.length && r.depth >= MILESTONES[r.msIndex].d) {
    const m = MILESTONES[r.msIndex];
    r.msIndex++;
    r.depth = m.d;
    r.narration = { m, t: 7 };
    if (m.d === 3800) {
      r.titanic = true;
    }
    if (m.final) {
      r.atBottom = true;
    }
  }
  // Resolve contact before the final narration can lead into the quiz.
  if (r.beast && advanceBeast(r.beast, r.depth, dt)) {
    r.beast.eat = 0;
    r.inv = 0;
    r.hurt = 0;
    game.shake = 2.5;
    game.flash = 1;
    playSfx("chomp");
    return;
  }
  if (narr) {
    narr.t -= dt;
    if (narr.t <= 0) {
      r.narration = null;
      if (narr.m.d === 332.35) {
        r.anchorT = 2.5; // shortly after: find an anchor
      }
      if (narr.m.final) {
        startQuiz();
        return;
      }
    }
  }
  if (!r.said5000 && r.depth >= MAZE_DEPTH) {
    r.said5000 = true;
    playVoice("5000m_mark");
  }
  if (!r.said8000 && r.depth >= 8000) {
    r.said8000 = true;
    playVoice("8000m_mark");
  }
  if (r.anchorT > 0 && !r.narration) {
    r.anchorT -= dt;
    if (r.anchorT <= 0) {
      spawnPickup("anchor");
    }
  }

  // comb jelly maze
  if (!narr && !r.maze && !r.mazeDone && !r.dark && r.depth >= MAZE_DEPTH) {
    startMaze(r);
  }
  if (r.maze) {
    updateMaze(r, r.maze, dt, scroll);
  }

  // darkness minigame
  if (!narr && !bossOn && !r.dark && !r.darkDone && r.depth >= DARK_GAME_DEPTH) {
    startDarkGame();
  }
  if (r.dark) {
    updateDarkGame(dt);
  }

  // extra special events (src/events)
  updateExtraEvents(r, dt, scroll, !narr && !bossOn && !r.dark && !r.maze && !r.atBottom);
  if (game.mode !== "play") return;

  // spawns
  const safeLookahead = !r.dark && !narr && !r.atBottom && inSafeLookahead(r);
  if (!narr && !bossOn && !r.dark && !r.maze && !r.activeEvent && !r.atBottom) {
    r.spawnT -= dt;
    if (r.spawnT <= 0) {
      const threat = r.dist / 100;
      const rate = (1.6 + r.depth / 2500) * (1 + 1.2 * threat ** 1.3);
      r.spawnT = 0.6 / rate;
      if (!safeLookahead) {
        spawnEntity();
      }
    }
    // Keep sea life around: always at least one (two in the shallows) animal on its way.
    r.lifeT -= dt;
    // Every species should be met twice: one about to leave its depth range comes now.
    const due = r.lifeT <= 0 && !safeLookahead ? animalRunningOut(r) : undefined;
    if (due) {
      spawnEntity(true, due);
      r.lifeT = 1;
    }
    if (r.lifeT <= 0 && !safeLookahead) {
      const want = r.depth < 600 ? 2 : 1;
      let have = 0;
      for (const e of game.entities) {
        if (e.type === "friendly" && !e.panicked && e.y > -60 && ++have === want) break;
      }
      if (have < want) {
        spawnEntity(true);
        r.lifeT = 0.8 + Math.random() * 0.8;
      }
    }
  }
  const pickupsOk =
    !r.dark &&
    !r.activeEvent &&
    !narr &&
    !r.atBottom &&
    !safeLookahead &&
    (r.darkDone ||
      (DARK_GAME_DEPTH - r.depth) / (r.sink * depthRateMul(r.depth)) >
        (H + 420) / (r.sink * PX) + 0.3);
  r.airT -= dt;
  if (r.airT <= 0 && pickupsOk) {
    r.airT = (5 + Math.random() * 3) / 1.2;
    spawnPickup("air");
  }
  r.pearlT -= dt;
  if (r.pearlT <= 0 && !bossOn && pickupsOk) {
    r.pearlT = 18 + Math.random() * 10;
    spawnPickup("pearl");
  }
  orbitPet(r, dt);

  // boss
  if (bossOn) {
    updateBoss(dt);
  }

  updateEntities(r, dt, scroll);
}

function orbitPet(r: Run, dt: number) {
  if (!r.pet) return;
  r.pet.angle = (r.pet.angle + dt * 1.05 + Math.PI * 2) % (Math.PI * 2);
  const orbitLimit = Math.max(65, wallInset(r.depth) + 72);
  const targetX = Math.max(orbitLimit, Math.min(W - orbitLimit, r.x + Math.cos(r.pet.angle) * 105));
  const targetY = PLAYER_Y + Math.sin(r.pet.angle) * 55;
  r.pet.x += (targetX - r.pet.x) * Math.min(1, dt * 4.2);
  r.pet.y += (targetY - r.pet.y) * Math.min(1, dt * 4.2);
}

function keepOnScreen() {
  retain(
    game.entities,
    (e) => !e.dead && e.y > -300 && e.y < H + 500 && e.x > -400 && e.x < W + 400,
  );
}

// Behind a closing scene the trench keeps moving and coasts to a stop, so the dive
// doesn't look frozen. Nothing can touch the diver any more.
export function driftWorld(dt: number, since: number) {
  const r = getRun();
  const sinkMs = r.boss || r.atBottom ? 0 : r.sink;
  const scroll = sinkMs * PX * Math.exp(-since * 1.6);
  r.wallOff += scroll * dt;
  r.vx *= Math.pow(0.02, dt);
  const inset = Math.max(0, wallInset(r.depth));
  r.x = Math.max(inset + 40, Math.min(W - inset - 40, r.x + r.vx * dt));
  orbitPet(r, dt);
  for (const e of game.entities) moveEntity(e, r, dt, scroll * dt);
  keepOnScreen();
}

function moveEntity(e: Entity, r: Run, dt: number, scrollStep: number) {
  e.t += dt;
  if (e.type === "mazeJelly") {
    e.y -= scrollStep;
    return;
  }
  e.y -= e.type === "rock" && e.darkRock ? e.vy * dt : scrollStep;
  if (e.type === "jelly") {
    e.x += Math.sin(e.t * 1.3) * 40 * dt;
    e.y += Math.sin(e.t * 2) * 30 * dt - 20 * dt;
  } else if (e.type === "eel") {
    e.x += e.dir * 460 * dt;
    e.y -= 40 * dt;
  } else if (e.type === "friendly") {
    e.anim += dt * ANIMAL_DEFS[e.species].fps * e.pace * (e.panicked ? 2 : 1);
    // Animals never turn around: they always swim the way they face (e.dir).
    if (e.panicked) {
      e.y -= 330 * dt;
      e.x += e.dir * 260 * dt;
      e.panicFlash = Math.max(0, e.panicFlash - dt);
    } else {
      e.x += e.dir * e.swim * (e.cautious ? 2 : 1) * dt;
      e.y += Math.sin(e.t * 1.7 + e.phase) * 22 * dt;
    }
  } else if (e.type === "pet" || e.type === "anchor") {
    // Homes in on the diver so it can't be dodged.
    const dx = r.x - e.x;
    e.x += Math.sign(dx) * Math.min(Math.abs(dx), 1100 * dt);
    if (e.y < PLAYER_Y) e.y = PLAYER_Y;
  } else if (e.type === "boltLight") {
    e.y += e.vy * dt;
    e.x += e.vx * dt;
  } else {
    e.y += Math.sin(e.t * 2) * 15 * dt;
  }
}

// Queues the "new sighting" card the first time an animal is seen on a dive.
function introduce(r: Run, id: Run["factQueue"][number]) {
  if (r.seenAnimals[id]) return;
  r.seenAnimals[id] = true;
  r.factQueue.push(id);
}

function updateEntities(r: Run, dt: number, scroll: number) {
  const scrollStep = scroll * dt;
  for (const e of game.entities) {
    moveEntity(e, r, dt, scrollStep);
    if (e.type === "mazeJelly") {
      if (touchesMazeJelly(e, r.x)) collide(e);
      if (e.y < H - 80 && e.y > 0) introduce(r, "comb");
      continue;
    }
    const distSquared = (e.x - r.x) ** 2 + (e.y - PLAYER_Y) ** 2;
    if (e.type === "pet" && !e.spotted && e.y < H - 80) {
      e.spotted = true;
      introduce(r, "anglerfish");
    }
    if (
      e.type === "friendly" &&
      !e.spotted &&
      e.y < H - 80 &&
      e.y > 0 &&
      (e.lightFade ?? 1) > 0.3
    ) {
      e.spotted = true;
      introduce(r, e.species);
    }
    // Stinging jellies and maze jellies are comb jellies too: the first one seen
    // introduces them.
    if (e.type === "eel" && e.x > 0 && e.x < W && e.y < H - 80 && e.y > 0) {
      introduce(r, "eel");
    }
    if (e.type === "jelly" && e.y < H - 80 && e.y > 0) {
      introduce(r, "comb");
    }
    if (e.type === "friendly") {
      // A little extra room to calm down keeps it from flickering at the edge.
      e.cautious = !e.panicked && distSquared < (e.rad + (e.cautious ? 260 : 230)) ** 2;
      e.alert += ((e.cautious ? 1 : 0) - e.alert) * Math.min(1, dt * 6);
      if (!e.panicked && distSquared < (e.rad + 92) ** 2) {
        e.panicked = true;
        e.panicFlash = 0.55;
        const gained = Math.round(disturb(20));
        burst(e.x, e.y, "150,240,255", 22, 300);
        pop(e.x, e.y - 36, t("+{amount} disturbance", { amount: gained }), "#b9ecff");
      }
    } else if (distSquared < (e.rad + 32) ** 2) {
      collide(e);
    } else if ((e.type === "jelly" || e.type === "eel") && distSquared < (e.rad + 130) ** 2) {
      disturb((4 + r.dist * 0.04) * dt);
    }
  }
  keepOnScreen();
}

function collide(e: Entity) {
  const run = getRun();
  const r = run;
  if (e.type === "air") {
    e.dead = true;
    r.air = Math.min(r.maxAir, r.air + 22);
    burst(e.x, e.y, "200,240,255", 12);
    pop(e.x, e.y - 30, t("{amount} air", { amount: "+22" }));
  } else if (e.type === "pet") {
    e.dead = true;
    r.pet = { x: e.x, y: e.y, angle: Math.atan2(e.y - PLAYER_Y, e.x - r.x) };
    if (!r.practice) {
      progression.meta.anglerUnlocked = true;
      saveMeta();
    }
    burst(e.x, e.y, "255,190,100", 32, 330);
    burst(e.x, e.y, "120,235,255", 24, 270);
    game.shake = 0.25;
    pop(e.x, e.y - 40, t("The anglerfish bonds with you! Your lights awaken."), "#ffe2a0");
    playVoice("picked_anglerfish");
    playSfx("dash");
  } else if (e.type === "anchor") {
    e.dead = true;
    r.sink *= 1.6;
    burst(e.x, e.y, "200,210,225", 26, 300);
    game.shake = 0.3;
    pop(e.x, e.y - 40, t("You grab an old anchor and sink much faster!"), "#dfe8f0");
    playVoice("weight_upgrade");
  } else if (e.type === "pearl") {
    e.dead = true;
    burst(e.x, e.y, "255,230,160", 24, 300);
    openChoice();
  } else if (e.type === "rock" && e.darkRock) {
    // Dark minigame: a crash halves your current air (brief grace so one row can't hit twice).
    e.dead = true;
    if (r.inv > 0) return;
    burst(e.x, e.y, "120,130,150", 24);
    game.flash = 0.5;
    game.shake = 0.5;
    playSfx("hit");
    playVoice("failed_instruction");
    const lost = Math.round(r.air / 2);
    r.air -= lost;
    r.inv = 1.2;
    r.hurt = 1.2;
    pop(e.x, e.y - 40, t("{amount} air", { amount: -lost }), "#ff9a9a");
  } else if (e.type === "jelly" || e.type === "mazeJelly") {
    e.dead = true;
    burst(e.x, e.y, "220,180,255", 18);
    const gained = Math.round(disturb(18));
    if (gained > 0) {
      pop(e.x, e.y - 36, t("+{amount} disturbance", { amount: gained }), "#b9ecff");
    }
  } else if (r.inv <= 0) {
    e.dead = true;
    burst(e.x, e.y, e.type === "rock" ? "120,130,150" : "255,140,220", 18);
    if (e.type === "eel") {
      disturb(18);
    }
    const seen = (e.lightFade ?? 1) > 0.5;
    damage(
      60,
      "were struck by " +
        (e.type === "rock"
          ? "a falling rock"
          : "an angry " + (e.type === "boltLight" ? "lantern queen" : e.type)),
      seen,
    );
  }
}

function updateBoss(dt: number) {
  const run = getRun();
  const b = run.boss;
  if (!b) return;
  b.t -= dt;
  b.x += (run.x - b.x) * 0.6 * dt;
  b.shotT -= dt;
  if (b.shotT <= 0) {
    const fury = 1 - b.t / b.max;
    b.shotT = 0.9 - fury * 0.5;
    const n = 3 + Math.floor(fury * 3);
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i - (n - 1) / 2) * 0.25;
      game.entities.push({
        type: "boltLight",
        x: b.x,
        y: 900,
        vx: Math.cos(ang) * 420,
        vy: Math.sin(ang) * 420,
        t: 0,
        rad: 18,
        size: 36,
      });
    }
  }
  if (b.t <= 0) {
    run.boss = null;
    game.entities = game.entities.filter((e) => e.type !== "boltLight");
    run.bonusXp += 100;
    run.air = run.maxAir;
    pop(W / 2, 300, t("You survived the boss! +100 XP"), "#ffe080");
    burst(b.x, 900, "255,210,120", 40, 500);
    openChoice();
  }
}
