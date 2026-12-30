/**
 * Pure TypeScript 16-bit PCM RIFF/WAVE Audio Renderer & Live Plucked-Loom Web Audio Synth.
 */

export interface WavRenderResult {
  bytes: Uint8Array;
  sampleRate: number;
  durationSeconds: number;
  numSamples: number;
}

/**
 * Generates a real downloadable 16-bit mono PCM `.wav` file using Karplus-Strong
 * inspired harmonic plucked-string synthesis over the tapestry's derived melody.
 */
export function renderTapestryWav(
  melodyHz: number[],
  bands: number[],
  sampleRate = 22050
): WavRenderResult {
  const notes = melodyHz.length > 0 ? melodyHz : [293.66, 369.99, 440.0, 587.33];
  const noteStepSec = 0.42;
  const tailSec = 0.85;
  const durationSeconds = Number((notes.length * noteStepSec + tailSec).toFixed(2));
  const numSamples = Math.floor(durationSeconds * sampleRate);
  const floatBuf = new Float32Array(numSamples);

  for (let n = 0; n < notes.length; n++) {
    const freq = Math.max(80, Math.min(1800, notes[n]));
    const amp = 0.24 + 0.14 * (bands[n % Math.max(1, bands.length)] ?? 0.6);
    const startIdx = Math.floor(n * noteStepSec * sampleRate);
    const noteLen = Math.min(numSamples - startIdx, Math.floor(1.15 * sampleRate));

    for (let i = 0; i < noteLen; i++) {
      const t = i / sampleRate;
      const attack = Math.min(1, i / (0.008 * sampleRate));
      const decay = Math.exp(-t * 3.4);
      const decay2 = Math.exp(-t * 6.8);
      const body =
        Math.sin(2 * Math.PI * freq * t) * 0.68 +
        Math.sin(2 * Math.PI * freq * 2 * t) * 0.24 * decay2 +
        Math.sin(2 * Math.PI * freq * 3 * t) * 0.12 * Math.exp(-t * 10.5);
      floatBuf[startIdx + i] += amp * attack * decay * body;
    }
  }

  // Soft limiter + 16-bit PCM encode
  let peak = 0;
  for (let i = 0; i < numSamples; i++) {
    const a = Math.abs(floatBuf[i]);
    if (a > peak) peak = a;
  }
  const norm = peak > 0.92 ? 0.92 / peak : 1.0;

  const dataBytes = numSamples * 2;
  const wav = new Uint8Array(44 + dataBytes);
  const view = new DataView(wav.buffer);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) wav[off + i] = str.charCodeAt(i);
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floatBuf[i] * norm));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return { bytes: wav, sampleRate, durationSeconds, numSamples };
}

/**
 * Triggers a gentle plucked-string harmonic tone in the browser Web Audio API
 * (fails silently in non-browser or locked-audio contexts).
 */
export function playLoomPluck(
  ctx: AudioContext,
  freqHz: number,
  velocity = 0.55,
  durationSec = 0.65
): void {
  const now = ctx.currentTime;
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc1.type = "triangle";
  osc1.frequency.setValueAtTime(Math.max(85, Math.min(1600, freqHz)), now);
  osc2.type = "sine";
  osc2.frequency.setValueAtTime(Math.max(170, Math.min(3200, freqHz * 2)), now);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(2400, now);
  filter.frequency.exponentialRampToValueAtTime(520, now + durationSec);

  const vol = Math.max(0.04, Math.min(0.28, velocity * 0.24));
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(vol, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + durationSec + 0.02);
  osc2.stop(now + durationSec + 0.02);
}
