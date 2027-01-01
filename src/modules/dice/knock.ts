// The sound of a die that hits something: a short filtered click, lower for a bigger die.

import type { Kind } from "./style";

const PITCH: Partial<Record<Kind, number>> = { d20: 1300, d12: 1500, d4: 2300 };
let audio: AudioContext | undefined;
let noise: AudioBuffer;
let last = 0;

export function knock(force: number, kind: Kind) {
  if (!audio) {
    audio = new AudioContext();
    noise = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const t = audio.currentTime;
  if (t - last < 0.018) return;
  last = t;
  const source = audio.createBufferSource();
  source.buffer = noise;
  source.playbackRate.value = 0.8 + Math.random() * 0.4;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 2.4;
  filter.frequency.value = (PITCH[kind] ?? 1750) * (0.85 + Math.random() * 0.35);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(Math.min(0.8, force / 32), t);
  gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.07);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(t, Math.random() * 0.3, 0.09);
}
