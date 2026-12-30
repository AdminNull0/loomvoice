/**
 * Browser Web Audio synthesizer + live 5-second microphone FFT analyzer.
 * Raw microphone audio stays 100% local in the browser — only the 16-band
 * normalized harmonic profile is ever sent to AWS Amplify Postgres.
 */

import { aggregateFftFrames, type SpectrumProfile } from "./spectrum";
import { playLoomPluck } from "./audio-wav";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) sharedAudioCtx = new Ctor();
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function strumSingleWarp(freqHz: number, energy = 0.7): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playLoomPluck(ctx, freqHz, Math.max(0.25, Math.min(1, energy)), 0.72);
  } catch {
    // Ignore locked audio autoplay policies gracefully
  }
}

export function strumMelodySequence(
  melodyHz: number[],
  bands: number[],
  onStep?: (stepIndex: number) => void
): () => void {
  const timers: number[] = [];
  const stepMs = 210;
  melodyHz.forEach((hz, idx) => {
    const id = window.setTimeout(() => {
      onStep?.(idx);
      strumSingleWarp(hz, bands[idx % Math.max(1, bands.length)] ?? 0.65);
    }, idx * stepMs);
    timers.push(id);
  });
  const endId = window.setTimeout(() => onStep?.(-1), melodyHz.length * stepMs + 280);
  timers.push(endId);
  return () => timers.forEach((id) => window.clearTimeout(id));
}

export interface LiveMicCaptureHandle {
  stop: () => void;
  promise: Promise<SpectrumProfile>;
}

/**
 * Captures up to `durationMs` of live microphone audio via Web Audio AnalyserNode,
 * streaming live 16-band energy levels via `onLevel`, and resolves to a finalized
 * SpectrumProfile with zero audio ever leaving the device.
 */
export async function startMicSpectrumCapture(
  durationMs: number,
  onLiveBands: (bands: number[], progress: number) => void
): Promise<LiveMicCaptureHandle> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Microphone capture is unavailable in this browser. Try typing a phrase or selecting a museum preset.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  const ctx = getAudioContext();
  if (!ctx) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error("Web Audio API is unavailable in this browser.");
  }

  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.68;
  source.connect(analyser);

  const frames: Uint8Array[] = [];
  const liveBuf = new Uint8Array(analyser.frequencyBinCount);
  const startedAt = performance.now();
  let stopped = false;
  let rafId = 0;

  let resolvePromise!: (p: SpectrumProfile) => void;
  const promise = new Promise<SpectrumProfile>((resolve) => {
    resolvePromise = resolve;
  });

  const finalize = () => {
    if (stopped) return;
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    resolvePromise(aggregateFftFrames(frames, ctx.sampleRate));
  };

  const tick = () => {
    if (stopped) return;
    analyser.getByteFrequencyData(liveBuf);
    frames.push(new Uint8Array(liveBuf));
    const snapshot = aggregateFftFrames([liveBuf], ctx.sampleRate);
    const progress = Math.min(1, (performance.now() - startedAt) / durationMs);
    onLiveBands(snapshot.bands, progress);
    if (progress >= 1) {
      finalize();
      return;
    }
    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
  return { stop: finalize, promise };
}

export function triggerFileDownload(filename: string, content: BlobPart, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
