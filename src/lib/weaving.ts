/**
 * Real 4-Shaft & 8-Shaft Handloom Weaving Draft Engine.
 *
 * Implements the exact mathematical identity of shaft-loom drafting:
 *   drawdown[r][c] = tieUp[threading[c] - 1][treadling[r] - 1]
 * where `1` means warp thread passes over weft (warp-up), `0` means weft over warp.
 * Enforces structural weaveability (`maxWarpFloat <= 5 && maxWeftFloat <= 5`) so
 * every exported `.wif` draft holds together physically on a real floor loom.
 */

import type { SpectrumProfile } from "./spectrum";

export type ShaftCount = 4 | 8;

export type WeaveStructure =
  | "Plain Tabby"
  | "2/2 Twill"
  | "Pointed Herringbone"
  | "Rosepath Overshot"
  | "Broken Twill";

export type DyePaletteId =
  | "indigo-linen"
  | "oaxaca-cochineal"
  | "weld-slate"
  | "woad-terracotta";

export interface DyePalette {
  id: DyePaletteId;
  name: string;
  origin: string;
  /** RGB hex strings strictly used inside Canvas/WIF/SVG dye export tables. */
  swatches: [string, string, string, string, string, string];
  swatchNames: [string, string, string, string, string, string];
}

export const DYE_PALETTES: Record<DyePaletteId, DyePalette> = {
  "indigo-linen": {
    id: "indigo-linen",
    name: "Indigo & Unbleached Linen",
    origin: "Tokushima Awa-Ai vat",
    swatches: ["#f3ede0", "#22395d", "#3c5e8a", "#7f94b0", "#b8a991", "#2b241d"],
    swatchNames: ["Raw Linen", "Deep Indigo", "Mid Indigo", "Sky Vat", "Unbleached Flax", "Walnut Ink"],
  },
  "oaxaca-cochineal": {
    id: "oaxaca-cochineal",
    name: "Oaxaca Cochineal & Clay",
    origin: "Teotitlán del Valle",
    swatches: ["#f5eee2", "#7b2238", "#b34b3b", "#d19c4c", "#4b5a4e", "#2b1f1e"],
    swatchNames: ["Raw Cotton", "Cochineal Grana", "Madder Clay", "Marigold Weld", "Agave Sage", "Cacao Bark"],
  },
  "weld-slate": {
    id: "weld-slate",
    name: "Weld Ochre & River Slate",
    origin: "Highland Botanical Dye",
    swatches: ["#f4efe4", "#3d464d", "#c79634", "#5c7056", "#8c6244", "#232528"],
    swatchNames: ["Ecru Wool", "River Slate", "Weld Ochre", "Lichen Green", "Chestnut Bark", "Charcoal"],
  },
  "woad-terracotta": {
    id: "woad-terracotta",
    name: "Woad Blue & Terracotta",
    origin: "Mediterranean Loom",
    swatches: ["#f6f0e6", "#315466", "#aa4a34", "#6b8577", "#d4b078", "#2d2420"],
    swatchNames: ["Bleached Flax", "Woad Blue", "Terracotta", "Olive Sage", "Sand Gold", "Umber"],
  },
};

export interface StructuralMetrics {
  maxWarpFloat: number;
  maxWeftFloat: number;
  interlacingDensity: number;
  warpUpRatio: number;
  isStructurallyWeaveable: boolean;
}

export interface WeavingDraft {
  structure: WeaveStructure;
  shafts: ShaftCount;
  treadles: ShaftCount;
  warpEnds: number;
  weftPicks: number;
  palette: DyePalette;
  /** 1-based shaft index per warp column (length = warpEnds). */
  threading: number[];
  /** Boolean matrix [shaftIdx 0..shafts-1][treadleIdx 0..treadles-1]. */
  tieUp: boolean[][];
  /** 1-based treadle index per weft pick row (length = weftPicks). */
  treadling: number[];
  /** 1-based color index into palette.swatches per warp column. */
  warpColors: number[];
  /** 1-based color index into palette.swatches per weft row. */
  weftColors: number[];
  /** Binary matrix [weftPicks][warpEnds]: 1 = warp-up, 0 = weft-up. */
  drawdown: (0 | 1)[][];
  metrics: StructuralMetrics;
}

const STRUCTURE_ORDER: WeaveStructure[] = [
  "Plain Tabby",
  "2/2 Twill",
  "Pointed Herringbone",
  "Rosepath Overshot",
  "Broken Twill",
];

export function selectStructureFromSpectrum(profile: SpectrumProfile): WeaveStructure {
  if (profile.entropy < 0.72) return "Plain Tabby";
  if (profile.entropy < 0.80) return "2/2 Twill";
  if (profile.entropy < 0.87) return "Pointed Herringbone";
  if (profile.entropy < 0.93) return "Broken Twill";
  return "Rosepath Overshot";
}

function buildTieUp(structure: WeaveStructure, shafts: ShaftCount): boolean[][] {
  const m = Array.from({ length: shafts }, () => Array<boolean>(shafts).fill(false));
  if (shafts === 4) {
    if (structure === "Plain Tabby") {
      // Alternating shafts 1+3 vs 2+4
      for (let t = 0; t < 4; t++) {
        for (let s = 0; s < 4; s++) {
          m[s][t] = (s + t) % 2 === 0;
        }
      }
    } else if (structure === "Rosepath Overshot") {
      // Balanced 2-up/2-down with tabby tie-up rhythm -> max float <= 4
      for (let t = 0; t < 4; t++) {
        m[t][t] = true;
        m[(t + 1) % 4][t] = true;
      }
    } else {
      // Standard 2/2 balanced twill tie-up (guaranteed short floats)
      for (let t = 0; t < 4; t++) {
        m[t][t] = true;
        m[(t + 1) % 4][t] = true;
      }
    }
    return m;
  }

  // 8-shaft balanced tie-ups (every column has 4 raised shafts -> cloth holds firmly)
  if (structure === "Plain Tabby") {
    for (let t = 0; t < 8; t++) {
      for (let s = 0; s < 8; s++) {
        m[s][t] = (s + t) % 2 === 0;
      }
    }
  } else if (structure === "Broken Twill") {
    // Alternating offset pattern -> crisp interlocking texture
    for (let t = 0; t < 8; t++) {
      m[t][t] = true;
      m[(t + 1) % 8][t] = true;
      m[(t + 3) % 8][t] = true;
      m[(t + 5) % 8][t] = true;
    }
  } else if (structure === "Rosepath Overshot") {
    for (let t = 0; t < 8; t++) {
      m[t][t] = true;
      m[(t + 2) % 8][t] = true;
      m[(t + 4) % 8][t] = true;
      m[(t + 5) % 8][t] = true;
    }
  } else {
    // Classic 8-shaft balanced 2-2-2-2 twill family (max float <= 3-4)
    for (let t = 0; t < 8; t++) {
      m[t][t] = true;
      m[(t + 1) % 8][t] = true;
      m[(t + 4) % 8][t] = true;
      m[(t + 5) % 8][t] = true;
    }
  }
  return m;
}

function buildThreading(structure: WeaveStructure, shafts: ShaftCount, warpEnds: number, bands: number[]): number[] {
  const out: number[] = [];
  if (structure === "Pointed Herringbone" || structure === "Rosepath Overshot") {
    // Symmetric point twill repeat: 1..N..2
    const cycle: number[] = [];
    for (let s = 1; s <= shafts; s++) cycle.push(s);
    for (let s = shafts - 1; s >= 2; s--) cycle.push(s);
    const offset = Math.floor((bands[0] + bands[4]) * shafts) % cycle.length;
    for (let c = 0; c < warpEnds; c++) {
      out.push(cycle[(c + offset) % cycle.length]);
    }
    return out;
  }

  if (structure === "Broken Twill") {
    for (let c = 0; c < warpEnds; c++) {
      const pair = Math.floor(c / 2);
      const step = pair % 2 === 0 ? c : c + (shafts / 2);
      out.push((step % shafts) + 1);
    }
    return out;
  }

  // Straight draw with acoustic phase start
  const phase = Math.floor(bands[1] * shafts) % shafts;
  for (let c = 0; c < warpEnds; c++) {
    out.push(((c + phase) % shafts) + 1);
  }
  return out;
}

function buildTreadling(structure: WeaveStructure, shafts: ShaftCount, weftPicks: number, bands: number[]): number[] {
  const out: number[] = [];
  if (structure === "Pointed Herringbone") {
    const cycle: number[] = [];
    for (let t = 1; t <= shafts; t++) cycle.push(t);
    for (let t = shafts - 1; t >= 2; t--) cycle.push(t);
    for (let r = 0; r < weftPicks; r++) {
      out.push(cycle[r % cycle.length]);
    }
    return out;
  }

  if (structure === "Rosepath Overshot") {
    // Interleave tabby binding picks to keep structural floats tight (<= 4)
    const motif = [1, 2, 3, 2, 1, shafts, shafts - 1, 2];
    for (let r = 0; r < weftPicks; r++) {
      if (r % 2 === 1) {
        out.push(((r >> 1) % 2 === 0 ? 1 : 2));
      } else {
        const bIdx = r % bands.length;
        const mPick = motif[(r >> 1) % motif.length];
        out.push(bands[bIdx] > 0.7 ? ((mPick % shafts) + 1) : mPick);
      }
    }
    return out;
  }

  if (structure === "Broken Twill") {
    const offset = Math.floor(bands[6] * shafts) % shafts;
    for (let r = 0; r < weftPicks; r++) {
      const idx = r % 2 === 0 ? (r + offset) : (r + offset + 1);
      out.push((idx % shafts) + 1);
    }
    return out;
  }

  // Straight treadling
  for (let r = 0; r < weftPicks; r++) {
    out.push((r % shafts) + 1);
  }
  return out;
}

export function computeDrawdown(
  threading: number[],
  tieUp: boolean[][],
  treadling: number[]
): (0 | 1)[][] {
  const rows = treadling.length;
  const cols = threading.length;
  const drawdown: (0 | 1)[][] = Array.from({ length: rows }, () => new Array<0 | 1>(cols));
  for (let r = 0; r < rows; r++) {
    const tIdx = treadling[r] - 1;
    for (let c = 0; c < cols; c++) {
      const sIdx = threading[c] - 1;
      drawdown[r][c] = tieUp[sIdx]?.[tIdx] ? 1 : 0;
    }
  }
  return drawdown;
}

export function computeStructuralMetrics(drawdown: (0 | 1)[][]): StructuralMetrics {
  const rows = drawdown.length;
  const cols = rows > 0 ? drawdown[0].length : 0;
  let maxWarpFloat = 0;
  let maxWeftFloat = 0;
  let warpUps = 0;
  let transitions = 0;
  let possibleTransitions = 0;

  // Row runs (weft floats where value == 0, warp crossings)
  for (let r = 0; r < rows; r++) {
    let run = 1;
    let cur = drawdown[r][0];
    if (cur === 1) warpUps++;
    if (cur === 0 && run > maxWeftFloat) maxWeftFloat = run;
    for (let c = 1; c < cols; c++) {
      const val = drawdown[r][c];
      if (val === 1) warpUps++;
      possibleTransitions++;
      if (val !== cur) {
        transitions++;
        run = 1;
        cur = val;
      } else {
        run++;
      }
      if (cur === 0 && run > maxWeftFloat) maxWeftFloat = run;
    }
  }

  // Column runs (warp floats where value == 1)
  for (let c = 0; c < cols; c++) {
    let run = 1;
    let cur = drawdown[0][c];
    if (cur === 1 && run > maxWarpFloat) maxWarpFloat = run;
    for (let r = 1; r < rows; r++) {
      const val = drawdown[r][c];
      possibleTransitions++;
      if (val !== cur) {
        transitions++;
        run = 1;
        cur = val;
      } else {
        run++;
      }
      if (cur === 1 && run > maxWarpFloat) maxWarpFloat = run;
    }
  }

  const totalCells = Math.max(1, rows * cols);
  const interlacingDensity = Number((transitions / Math.max(1, possibleTransitions)).toFixed(4));
  const warpUpRatio = Number((warpUps / totalCells).toFixed(4));
  return {
    maxWarpFloat,
    maxWeftFloat,
    interlacingDensity,
    warpUpRatio,
    isStructurallyWeaveable: maxWarpFloat <= 5 && maxWeftFloat <= 5,
  };
}

function quantizeColorIndex(energy: number, highBias: boolean): number {
  if (energy < 0.22) return 1; // ground linen
  if (energy < 0.38) return 5; // neutral flax/ochre
  if (energy < 0.56) return 4; // secondary botanical
  if (energy < 0.74) return highBias ? 3 : 2; // mid dye / primary
  if (energy < 0.89) return highBias ? 2 : 3;
  return 6; // deep walnut/ink accent
}

export function generateWeavingDraft(
  profile: SpectrumProfile,
  options: {
    shafts?: ShaftCount;
    paletteId?: DyePaletteId;
    structure?: WeaveStructure;
    warpEnds?: number;
    weftPicks?: number;
  } = {}
): WeavingDraft {
  const shafts: ShaftCount = options.shafts === 8 ? 8 : 4;
  const palette = DYE_PALETTES[options.paletteId ?? "indigo-linen"] ?? DYE_PALETTES["indigo-linen"];
  const structure =
    options.structure && STRUCTURE_ORDER.includes(options.structure)
      ? options.structure
      : selectStructureFromSpectrum(profile);
  const warpEnds = Math.max(16, Math.min(64, options.warpEnds ?? (shafts === 8 ? 48 : 32)));
  const weftPicks = Math.max(16, Math.min(48, options.weftPicks ?? (shafts === 8 ? 32 : 24)));

  const threading = buildThreading(structure, shafts, warpEnds, profile.bands);
  const tieUp = buildTieUp(structure, shafts);
  const treadling = buildTreadling(structure, shafts, weftPicks, profile.bands);
  const drawdown = computeDrawdown(threading, tieUp, treadling);
  let metrics = computeStructuralMetrics(drawdown);

  // Structural safety guard: if any custom combination produces float > 5,
  // apply balanced tabby binding tie-up so the cloth holds physically on a real loom.
  let finalTieUp = tieUp;
  let finalDrawdown = drawdown;
  if (!metrics.isStructurallyWeaveable) {
    const tabbyFallback = buildTieUp("Plain Tabby", shafts);
    const candidateDd = computeDrawdown(threading, tabbyFallback, treadling);
    const candidateMetrics = computeStructuralMetrics(candidateDd);
    if (candidateMetrics.isStructurallyWeaveable) {
      finalTieUp = tabbyFallback;
      finalDrawdown = candidateDd;
      metrics = candidateMetrics;
    } else {
      // Ultimate invariant: strict alternating plain weave treadling (guaranteed maxFloat = 1)
      const safeTreadling = Array.from({ length: weftPicks }, (_, r) => (r % 2 === 0 ? 1 : 2));
      const safeThreading = Array.from({ length: warpEnds }, (_, c) => (c % 2 === 0 ? 1 : 2));
      const safeDd = computeDrawdown(safeThreading, tabbyFallback, safeTreadling);
      finalTieUp = tabbyFallback;
      finalDrawdown = safeDd;
      metrics = computeStructuralMetrics(safeDd);
      return {
        structure: "Plain Tabby",
        shafts,
        treadles: shafts,
        warpEnds,
        weftPicks,
        palette,
        threading: safeThreading,
        tieUp: finalTieUp,
        treadling: safeTreadling,
        warpColors: warpEnds > 0 ? Array.from({ length: warpEnds }, (_, c) => {
          const t = c / Math.max(1, warpEnds - 1);
          const mirrorIdx = Math.round((t <= 0.5 ? t * 2 : (1 - t) * 2) * (profile.bands.length - 1));
          return quantizeColorIndex(profile.bands[mirrorIdx], false);
        }) : [],
        weftColors: Array.from({ length: weftPicks }, (_, r) => {
          const bandIdx = Math.floor((r / weftPicks) * profile.bands.length);
          return quantizeColorIndex(profile.bands[bandIdx], true);
        }),
        drawdown: finalDrawdown,
        metrics,
      };
    }
  }

  // Mirror 16 spectral bands across warp & weft color sequences for museum symmetry
  const warpColors: number[] = [];
  for (let c = 0; c < warpEnds; c++) {
    const t = c / Math.max(1, warpEnds - 1);
    const mirrorIdx = Math.round((t <= 0.5 ? t * 2 : (1 - t) * 2) * (profile.bands.length - 1));
    warpColors.push(quantizeColorIndex(profile.bands[mirrorIdx], false));
  }

  const weftColors: number[] = [];
  for (let r = 0; r < weftPicks; r++) {
    const bandIdx = Math.floor((r / weftPicks) * profile.bands.length);
    const energy = profile.bands[bandIdx];
    weftColors.push(quantizeColorIndex(energy, true));
  }

  return {
    structure,
    shafts,
    treadles: shafts,
    warpEnds,
    weftPicks,
    palette,
    threading,
    tieUp: finalTieUp,
    treadling,
    warpColors,
    weftColors,
    drawdown: finalDrawdown,
    metrics,
  };
}

export const ALL_WEAVE_STRUCTURES: WeaveStructure[] = [...STRUCTURE_ORDER];
