import { assetUrl } from "./urls.ts";

const music = new Audio(assetUrl("abyss-music.mp3"));
music.loop = true;
music.volume = 0.5;
const sfx = {
  dash: new Audio(assetUrl("dash.mp3")),
  hit: new Audio(assetUrl("hit.mp3")),
  chomp: new Audio(assetUrl("beast-chomp.mp3")),
};
sfx.chomp.volume = 1;
let audioUnlocked = false;
// Set once a dive is lost: nothing plays until the next dive starts.
let silenced = false;

function canPlayAudio() {
  return !silenced && !document.hidden && document.hasFocus();
}

// Stops the music, the voice and every sound effect, and keeps them quiet.
export function silenceAudio() {
  silenced = true;
  music.pause();
  stopVoice();
  for (const sound of Object.values(sfx)) sound.pause();
}

// Lets sound play again (a new dive), and restarts the music if it was playing.
export function allowAudio() {
  if (!silenced) return;
  silenced = false;
  if (audioUnlocked) unlockAudio();
}

export function unlockAudio() {
  if (!canPlayAudio()) return;
  audioUnlocked = true;
  if (music.paused) music.play().catch(() => {});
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
    if (audioUnlocked) unlockAudio();
    resumeVoice();
  } else {
    music.pause();
    currentVoice?.audio.pause();
    for (const sound of Object.values(sfx)) sound.pause();
  }
}

document.addEventListener("visibilitychange", syncAudio);
window.addEventListener("blur", syncAudio);
window.addEventListener("focus", syncAudio);

export function playFinalVoice() {
  playVoice(voices.final_voice_encounter ? "final_voice_encounter" : "Final_voice_encounter");
}
