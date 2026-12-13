import assert from "node:assert/strict";
import test from "node:test";
import { prepareMusicLoop } from "../src/assets/music-loop.ts";

for (const sampleRate of [44100, 48000]) {
  test(`music crossfades into the first beat at ${sampleRate} Hz`, () => {
    const length = Math.floor(15.04 * sampleRate);
    const intro = new Float32Array(length).fill(1, 0, sampleRate);
    const tail = new Float32Array(length).fill(1, 14 * sampleRate);
    const { loopStart, loopEnd } = prepareMusicLoop({
      sampleRate,
      numberOfChannels: 2,
      getChannelData: (channel) => (channel === 0 ? intro : tail),
    });

    const start = Math.round(loopStart * sampleRate);
    const end = Math.round(loopEnd * sampleRate);
    assert.equal(start, 0.3 * sampleRate);
    assert.ok(end < length);
    assert.equal(intro[end - 1], intro[start]);
    assert.ok(Math.abs(tail[end - 1] - tail[start]) < 1e-6);
    for (let i = end - Math.round(0.22 * sampleRate); i < end; i++) {
      assert.ok(Math.abs(intro[i] ** 2 + tail[i] ** 2 - 1) < 1e-6);
      assert.ok(Math.abs(intro[i] - intro[i - 1]) < 0.001);
      assert.ok(Math.abs(tail[i] - tail[i - 1]) < 0.001);
    }
  });
}
