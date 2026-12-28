import { prepareMusicLoop } from "./music-loop.ts";
import { assetUrl } from "./urls.ts";

const MUSIC_VOLUME = 0.5;
const MUSIC_FADE_MS = 900;
let music: { context: AudioContext; volume: AudioParam } | undefined;
let musicFade = 0;
const sfx = {
  dash: new Audio(assetUrl("dash.mp3")),
  hit: new Audio(assetUrl("hit.mp3")),
  chomp: new Audio(assetUrl("beast-chomp.mp3")),
};
sfx.chomp.volume = 1;
// Quiet cues for the death sequences. They still play after a lost dive silences the rest.
const stings = {
  ink: new Audio(assetUrl("death_ink.mp3")),
  beast: new Audio(assetUrl("death_beast.mp3")),
  air: new Audio(assetUrl("death_air.mp3")),
};
stings.ink.volume = 0.5;
stings.beast.volume = 0.7;
stings.air.volume = 0.7;
const drone = new Audio(assetUrl("dive_log_drone.mp3"));
drone.loop = true;
drone.volume = 0.35;
let droneWanted = false;
// Set once a dive is lost: nothing plays until the next dive starts.
let silenced = false;
let paused = false;

function canHear() {
  return !paused && !document.hidden && document.hasFocus();
}

function canPlayAudio() {
  return !silenced && canHear();
}

export type Sting = keyof typeof stings;

export function playSting(name: Sting) {
  if (!canHear()) return;
  const a = stings[name];
  a.currentTime = 0;
  a.play().catch(() => {});
}

export function stopStings() {
  for (const sound of Object.values(stings)) {
    sound.pause();
    sound.currentTime = 0;
  }
}

// The low drone under the dive log. Safe to call every frame.
export function setDrone(on: boolean) {
  droneWanted = on;
  if (on && canHear() && drone.paused) {
    drone.play().catch(() => {});
  } else if (!on && !drone.paused) {
    drone.pause();
    drone.currentTime = 0;
  }
}

// Holds every sound while the game is paused and picks them back up afterwards.
export function setAudioPaused(on: boolean) {
  if (paused === on) return;
  paused = on;
  syncAudio();
}

function stopMusicFade() {
  clearInterval(musicFade);
  musicFade = 0;
}

// Keeps everything quiet until the next dive. The music fades out and a sound effect
// already playing (the hit that ended the dive) finishes, so the end doesn't cut off.
export function silenceAudio() {
  silenced = true;
  stopVoice();
  for (const sound of Object.values(stings)) sound.pause();
  stopMusicFade();
  if (!music || !canHear()) return;
  const { context, volume } = music;
  const start = performance.now();
  musicFade = window.setInterval(() => {
    const k = (performance.now() - start) / MUSIC_FADE_MS;
    if (k >= 1) {
      volume.value = 0;
      void context.suspend();
      stopMusicFade();
      return;
    }
    volume.value = MUSIC_VOLUME * (1 - k) ** 2;
  }, 30);
}

// Lets sound play again (a new dive), and restarts the music if it was playing.
export function allowAudio() {
  if (!silenced) return;
  silenced = false;
  stopMusicFade();
  if (music) {
    music.volume.value = MUSIC_VOLUME;
    unlockAudio();
  }
}

async function startMusic(context: AudioContext, gain: GainNode, url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not load background music");
  const buffer = await context.decodeAudioData(await response.arrayBuffer());
  const { loopStart, loopEnd } = prepareMusicLoop(buffer);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = loopStart;
  source.loopEnd = loopEnd;
  source.connect(gain);
  source.start();
}

export function unlockAudio() {
  if (!canPlayAudio()) return;
  if (!music) {
    const url = assetUrl("abyss-music.mp3");
    if (!url) return;
    const context = new AudioContext();
    const gain = context.createGain();
    gain.gain.value = MUSIC_VOLUME;
    gain.connect(context.destination);
    music = { context, volume: gain.gain };
    startMusic(context, gain, url).catch(() => {
      music = undefined;
      void context.close();
    });
  }
  void music.context.resume();
}

export function playSfx(name: keyof typeof sfx) {
  if (!canPlayAudio()) return;
  const a = sfx[name];
  a.currentTime = 0;
  a.play().catch(() => {});
}

// Single voice channel: a new line interrupts the previous one.
const VOICE_FILES = [
  "darkness_mini_start",
  "darkness_mini_big_left",
  "darkness_mini_little_left",
  "center",
  "darkness_mini_little_right",
  "darkness_mini_big_right",
  "darkness_mini_end",
  "failed_instruction",
  "50_disturbance",
  "100_disturbance",
  "hit_dark",
  "hit_light",
  "picked_anglerfish",
  "oxygen_upgrade",
  "weight_upgrade",
  "start_playthrough",
  "final_voice_encounter",
  "Final_voice_encounter",
  "5000m_mark",
  "8000m_mark",
  "disturbance",
] as const;
type Voice = (typeof VOICE_FILES)[number];

const voices: Partial<Record<Voice, HTMLAudioElement>> = {};
for (const name of VOICE_FILES) {
  const path = assetUrl(`${name}.mp3`);
  if (path) {
    const voice = new Audio(path);
    voice.preload = "auto";
    voices[name] = voice;
  }
}
let currentVoice: { audio: HTMLAudioElement; finish: () => void } | null = null;

export function stopVoice() {
  if (!currentVoice) return;
  const { audio, finish } = currentVoice;
  audio.pause();
  finish();
}

export function playVoice(name: Voice, onEnd?: () => void) {
  if (!canPlayAudio()) {
    onEnd?.();
    return;
  }
  const startLine = voices.darkness_mini_start;
  if (startLine && currentVoice?.audio === startLine && !startLine.paused && !startLine.ended) {
    return; // The minigame waits for the darkness intro to finish.
  }
  stopVoice();

  const audio = voices[name];
  if (!audio) {
    onEnd?.();
    return;
  }
  const finish = () => {
    if (currentVoice?.finish !== finish) return;
    currentVoice = null;
    audio.onended = null;
    onEnd?.();
  };
  currentVoice = { audio, finish };
  audio.onended = finish;
  audio.currentTime = 0;
  resumeVoice();
}

function resumeVoice() {
  const voice = currentVoice;
  if (!voice || !voice.audio.paused) return;
  voice.audio.play().catch(() => {
    // Pausing an in-flight play request can reject without ending the line.
    if (canPlayAudio() && voice.audio.paused) voice.finish();
  });
}

function syncAudio() {
  if (canPlayAudio()) {
    if (music) unlockAudio();
    resumeVoice();
  } else if (!canHear() || !musicFade) {
    void music?.context.suspend();
    currentVoice?.audio.pause();
    if (!canHear()) for (const sound of Object.values(sfx)) sound.pause();
  }
  if (!canHear()) {
    drone.pause();
    for (const sound of Object.values(stings)) sound.pause();
  } else if (droneWanted) {
    setDrone(true);
  }
}

document.addEventListener("visibilitychange", syncAudio);
window.addEventListener("blur", syncAudio);
window.addEventListener("focus", syncAudio);

export function playFinalVoice() {
  playVoice(voices.final_voice_encounter ? "final_voice_encounter" : "Final_voice_encounter");
}
