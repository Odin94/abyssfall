const INTRO_START = 0.08;
const FIRST_BEAT = 0.3;
const LOOP_DURATION = 14.703;

export function prepareMusicLoop(
  buffer: Pick<AudioBuffer, "sampleRate" | "numberOfChannels" | "getChannelData">,
) {
  const { sampleRate } = buffer;
  const intro = Math.round(INTRO_START * sampleRate);
  const beat = Math.round(FIRST_BEAT * sampleRate);
  const period = Math.round(LOOP_DURATION * sampleRate);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = intro; i < beat; i++) {
      const angle = ((i - intro) / (beat - intro - 1)) * (Math.PI / 2);
      samples[period + i] = samples[period + i] * Math.cos(angle) + samples[i] * Math.sin(angle);
    }
  }
  return { loopStart: beat / sampleRate, loopEnd: (period + beat) / sampleRate };
}
