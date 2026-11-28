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
export function unlockAudio() {
  if (audioUnlocked) {
    return;
  }
  audioUnlocked = true;
  music.play().catch(() => {});
}
export function playSfx(name: keyof typeof sfx) {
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
  audio.play().catch(finish);
}

export function playFinalVoice() {
  playVoice(voices.final_voice_encounter ? "final_voice_encounter" : "Final_voice_encounter");
}
