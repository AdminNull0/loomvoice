/**
 * Strict Input DTO Validation & BOPLA Allowlists for LoomVoice BFF API routes.
 */

import { sanitizeSpectrum16 } from "./spectrum";
import { ALL_WEAVE_STRUCTURES, type DyePaletteId, type ShaftCount, type WeaveStructure } from "./weaving";

export const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{2,79}$/;
export const EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,189}\.[^\s@]{2,24}$/;

export const ALLOWED_PALETTES: readonly DyePaletteId[] = [
  "indigo-linen",
  "oaxaca-cochineal",
  "weld-slate",
  "woad-terracotta",
];

export const ALLOWED_VISIBILITIES = ["public", "unlisted", "private"] as const;
export type TapestryVisibility = (typeof ALLOWED_VISIBILITIES)[number];

export const ALLOWED_SOURCE_MODES = ["voice", "text", "preset"] as const;
export type SourceMode = (typeof ALLOWED_SOURCE_MODES)[number];

export interface ValidCreateTapestryInput {
  slug: string;
  title: string;
  story: string;
  shafts: ShaftCount;
  palette: DyePaletteId;
  visibility: TapestryVisibility;
  openToInvite: boolean;
  contributorName: string;
  sourceMode: SourceMode;
  phraseExcerpt: string;
  weaveStructure: WeaveStructure;
  warpDensity: number;
  dominantHz: number;
  spectrum16: number[];
  draftMeta: Record<string, string | number | boolean>;
}

export interface ValidAppendThreadInput {
  inviteCode: string | null;
  contributorName: string;
  sourceMode: SourceMode;
  phraseExcerpt: string;
  weaveStructure: WeaveStructure;
  warpDensity: number;
  dominantHz: number;
  spectrum16: number[];
  draftMeta: Record<string, string | number | boolean>;
}

export interface ValidResonantInput {
  spectrum16: number[];
  excludeSlug: string | null;
  limit: number;
}

export interface ValidAuthInput {
  email: string;
  password: string;
  name?: string;
}

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, maxLen);
}

function sanitizeDraftMeta(raw: unknown): Record<string, string | number | boolean> {
  if (!isRecord(raw)) return {};
  const allowedKeys = [
    "timbreLabel",
    "entropy",
    "centroid",
    "maxWarpFloat",
    "maxWeftFloat",
    "interlacingDensity",
  ] as const;
  const out: Record<string, string | number | boolean> = {};
  for (const key of allowedKeys) {
    const val = raw[key];
    if (key === "timbreLabel" && typeof val === "string") {
      out[key] = cleanText(val, 40);
    } else if (typeof val === "number" && Number.isFinite(val)) {
      out[key] = Number(val.toFixed(4));
    }
  }
  return out;
}

export function buildTapestrySlug(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56);
  const randBytes = new Uint8Array(4);
  crypto.getRandomValues(randBytes);
  const suffix = Array.from(randBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const prefix = base.length >= 3 ? base : "woven-voice";
  return `${prefix}-${suffix}`.slice(0, 79);
}

export function validateSlug(slug: string): boolean {
  return typeof slug === "string" && SLUG_REGEX.test(slug.toLowerCase().trim());
}

export function validateCreateTapestryInput(raw: unknown): ValidationResult<ValidCreateTapestryInput> {
  if (!isRecord(raw)) return { ok: false, error: "Request body must be a JSON object." };

  const title = cleanText(raw.title, 80);
  if (title.length < 2) return { ok: false, error: "Title must be between 2 and 80 characters." };

  const story = cleanText(raw.story, 400);
  const shafts = raw.shafts === 4 || raw.shafts === 8 ? raw.shafts : null;
  if (!shafts) return { ok: false, error: "Shafts must be 4 or 8." };

  const palette = ALLOWED_PALETTES.includes(raw.palette as DyePaletteId)
    ? (raw.palette as DyePaletteId)
    : null;
  if (!palette) return { ok: false, error: "Unsupported dye palette." };

  const visibility =
    raw.visibility === undefined
      ? "public"
      : ALLOWED_VISIBILITIES.includes(raw.visibility as TapestryVisibility)
        ? (raw.visibility as TapestryVisibility)
        : null;
  if (!visibility) return { ok: false, error: "Invalid visibility setting." };

  const openToInvite = raw.openToInvite === true;
  const contributorName = cleanText(raw.contributorName, 48) || "Anonymous Weaver";

  const sourceMode = ALLOWED_SOURCE_MODES.includes(raw.sourceMode as SourceMode)
    ? (raw.sourceMode as SourceMode)
    : null;
  if (!sourceMode) return { ok: false, error: "Invalid source mode." };

  const phraseExcerpt = cleanText(raw.phraseExcerpt, 160);
  const weaveStructure = ALL_WEAVE_STRUCTURES.includes(raw.weaveStructure as WeaveStructure)
    ? (raw.weaveStructure as WeaveStructure)
    : null;
  if (!weaveStructure) return { ok: false, error: "Unsupported weave structure." };

  const warpDensityRaw = raw.warpDensity;
  const warpDensity =
    typeof warpDensityRaw === "number" && Number.isInteger(warpDensityRaw)
      ? warpDensityRaw
      : null;
  if (warpDensity === null || warpDensity < 16 || warpDensity > 64) {
    return { ok: false, error: "Warp density must be an integer between 16 and 64." };
  }

  const dominantHzRaw = raw.dominantHz;
  const dominantHz =
    typeof dominantHzRaw === "number" && Number.isFinite(dominantHzRaw)
      ? Number(dominantHzRaw.toFixed(1))
      : null;
  if (dominantHz === null || dominantHz < 60 || dominantHz > 2000) {
    return { ok: false, error: "Dominant frequency must be between 60 and 2000 Hz." };
  }

  const spectrum16 = sanitizeSpectrum16(raw.spectrum16);
  if (!spectrum16) return { ok: false, error: "spectrum16 must contain exactly 16 finite numbers." };

  const providedSlug = typeof raw.slug === "string" ? raw.slug.toLowerCase().trim() : "";
  const slug = providedSlug && SLUG_REGEX.test(providedSlug) ? providedSlug : buildTapestrySlug(title);

  return {
    ok: true,
    data: {
      slug,
      title,
      story,
      shafts,
      palette,
      visibility,
      openToInvite,
      contributorName,
      sourceMode,
      phraseExcerpt,
      weaveStructure,
      warpDensity,
      dominantHz,
      spectrum16,
      draftMeta: sanitizeDraftMeta(raw.draftMeta),
    },
  };
}

export function validateAppendThreadInput(raw: unknown): ValidationResult<ValidAppendThreadInput> {
  if (!isRecord(raw)) return { ok: false, error: "Request body must be a JSON object." };

  const rawInvite = raw.inviteCode === undefined || raw.inviteCode === null ? "" : cleanText(raw.inviteCode, 32);
  const inviteCode = rawInvite ? rawInvite.toUpperCase() : null;

  const contributorName = cleanText(raw.contributorName, 48);
  if (contributorName.length < 1) {
    return { ok: false, error: "Contributor name is required (1 to 48 characters)." };
  }

  const sourceMode = ALLOWED_SOURCE_MODES.includes(raw.sourceMode as SourceMode)
    ? (raw.sourceMode as SourceMode)
    : null;
  if (!sourceMode) return { ok: false, error: "Invalid source mode." };

  const phraseExcerpt = cleanText(raw.phraseExcerpt, 160);
  const weaveStructure = ALL_WEAVE_STRUCTURES.includes(raw.weaveStructure as WeaveStructure)
    ? (raw.weaveStructure as WeaveStructure)
    : null;
  if (!weaveStructure) return { ok: false, error: "Unsupported weave structure." };

  const warpDensity =
    typeof raw.warpDensity === "number" && Number.isInteger(raw.warpDensity)
      ? raw.warpDensity
      : null;
  if (warpDensity === null || warpDensity < 16 || warpDensity > 64) {
    return { ok: false, error: "Warp density must be an integer between 16 and 64." };
  }

  const dominantHz =
    typeof raw.dominantHz === "number" && Number.isFinite(raw.dominantHz)
      ? Number(raw.dominantHz.toFixed(1))
      : null;
  if (dominantHz === null || dominantHz < 60 || dominantHz > 2000) {
    return { ok: false, error: "Dominant frequency must be between 60 and 2000 Hz." };
  }

  const spectrum16 = sanitizeSpectrum16(raw.spectrum16);
  if (!spectrum16) return { ok: false, error: "spectrum16 must contain exactly 16 finite numbers." };

  return {
    ok: true,
    data: {
      inviteCode,
      contributorName,
      sourceMode,
      phraseExcerpt,
      weaveStructure,
      warpDensity,
      dominantHz,
      spectrum16,
      draftMeta: sanitizeDraftMeta(raw.draftMeta),
    },
  };
}

export function validateResonantInput(raw: unknown): ValidationResult<ValidResonantInput> {
  if (!isRecord(raw)) return { ok: false, error: "Request body must be a JSON object." };
  const spectrum16 = sanitizeSpectrum16(raw.spectrum16);
  if (!spectrum16) return { ok: false, error: "spectrum16 must contain exactly 16 finite numbers." };

  let excludeSlug: string | null = null;
  if (raw.excludeSlug !== undefined && raw.excludeSlug !== null && raw.excludeSlug !== "") {
    if (typeof raw.excludeSlug !== "string" || !validateSlug(raw.excludeSlug)) {
      return { ok: false, error: "Invalid excludeSlug format." };
    }
    excludeSlug = raw.excludeSlug.toLowerCase().trim();
  }

  const limitRaw = raw.limit === undefined ? 4 : raw.limit;
  if (typeof limitRaw !== "number" || !Number.isInteger(limitRaw) || limitRaw < 1 || limitRaw > 12) {
    return { ok: false, error: "limit must be an integer between 1 and 12." };
  }

  return { ok: true, data: { spectrum16, excludeSlug, limit: limitRaw } };
}

export function validateAuthInput(raw: unknown, requireName = false): ValidationResult<ValidAuthInput> {
  if (!isRecord(raw)) return { ok: false, error: "Request body must be a JSON object." };
  const email = cleanText(raw.email, 254).toLowerCase();
  if (!EMAIL_REGEX.test(email)) return { ok: false, error: "Please enter a valid email address." };

  const password = typeof raw.password === "string" ? raw.password : "";
  if (password.length < 10 || password.length > 128) {
    return { ok: false, error: "Password must be between 10 and 128 characters." };
  }

  if (requireName) {
    const name = cleanText(raw.name, 64);
    if (name.length < 1) return { ok: false, error: "Please enter your weaver display name." };
    return { ok: true, data: { email, password, name } };
  }
  return { ok: true, data: { email, password } };
}

export function sanitizeSearchQuery(raw: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/[*(),."\\;:%_]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
}
