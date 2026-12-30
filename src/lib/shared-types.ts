import type { DyePaletteId, ShaftCount, WeaveStructure } from "./weaving";
import type { SpectrumProfile } from "./spectrum";

export interface TapestrySummary {
  id: string;
  slug: string;
  title: string;
  story: string;
  shafts: ShaftCount;
  palette: DyePaletteId;
  visibility: "public" | "unlisted" | "private";
  open_to_invite: boolean;
  thread_count: number;
  created_at: string;
  updated_at: string;
}

export interface TapestryThreadRecord {
  id: string;
  tapestry_id: string;
  band_index: number;
  contributor_name: string;
  source_mode: "voice" | "text" | "preset";
  phrase_excerpt: string;
  weave_structure: WeaveStructure;
  warp_density: number;
  dominant_hz: number;
  spectrum_16: number[];
  draft_meta: {
    timbreLabel?: string;
    entropy?: number;
    centroid?: number;
    maxWarpFloat?: number;
    maxWeftFloat?: number;
    interlacingDensity?: number;
  };
  created_at: string;
}

export interface ResonantMatch {
  slug: string;
  title: string;
  story: string;
  palette: DyePaletteId;
  shafts: ShaftCount;
  threadCount: number;
  similarity: number;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

const LOOM_SCALE_HZ = [
  146.83, 164.81, 185.0, 220.0, 246.94,
  293.66, 329.63, 369.99, 440.0, 493.88,
  587.33, 659.25, 739.99, 880.0, 987.77,
  1174.66,
];

export function profileFromThread(thread: TapestryThreadRecord): SpectrumProfile {
  const bands =
    Array.isArray(thread.spectrum_16) && thread.spectrum_16.length === 16
      ? thread.spectrum_16.map((v) => Math.max(0.05, Math.min(1, Number(v) || 0.2)))
      : Array.from({ length: 16 }, () => 0.35);

  const ranked = bands
    .map((val, idx) => ({ val, idx }))
    .sort((a, b) => b.val - a.val || a.idx - b.idx);
  const melodyHz = Array.from({ length: 8 }, (_, k) => LOOM_SCALE_HZ[ranked[(k * 2) % 16].idx]);

  return {
    bands,
    dominantHz: Number(thread.dominant_hz) || 293.7,
    centroid: Number(thread.draft_meta?.centroid) || 0.5,
    entropy: Number(thread.draft_meta?.entropy) || 0.85,
    melodyHz,
    timbreLabel: thread.draft_meta?.timbreLabel || "Warm Alto",
  };
}

export function slugifyFilename(title: string): string {
  const clean = (title || "loomvoice-tapestry")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return clean || "loomvoice-tapestry";
}
