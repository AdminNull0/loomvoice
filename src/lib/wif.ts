/**
 * Weaving Information File (.wif v1.1) Serializer & Round-Trip Validator.
 *
 * Compatible with Fiberworks PCW, WeaveIt, Weaving Works, and handloom CAD tools.
 */

import type { WeavingDraft } from "./weaving";

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function safeIniValue(value: string): string {
  return value.replace(/[\r\n=[\]]/g, " ").trim().slice(0, 100);
}

/**
 * Serializes a WeavingDraft into a compliant `.wif` v1.1 INI document.
 */
export function serializeWif(draft: WeavingDraft, title = "LoomVoice Tapestry"): string {
  const lines: string[] = [];
  lines.push("[WIF]");
  lines.push("Version=1.1");
  lines.push("Date=2026-12-26");
  lines.push("Developers=LoomVoice (AWS Amplify Gen 3)");
  lines.push(`Source Program=LoomVoice`);
  lines.push(`Source Version=1.0`);
  lines.push("");

  lines.push("[CONTENTS]");
  lines.push("COLOR PALETTE=yes");
  lines.push("TEXT=yes");
  lines.push("WEAVING=yes");
  lines.push("WARP=yes");
  lines.push("WEFT=yes");
  lines.push("COLOR TABLE=yes");
  lines.push("THREADING=yes");
  lines.push("TIEUP=yes");
  lines.push("TREADLING=yes");
  lines.push("WARP COLORS=yes");
  lines.push("WEFT COLORS=yes");
  lines.push("");

  lines.push("[TEXT]");
  lines.push(`Title=${safeIniValue(title)}`);
  lines.push(`Structure=${safeIniValue(draft.structure)}`);
  lines.push(`Notes=MaxWarpFloat=${draft.metrics.maxWarpFloat} MaxWeftFloat=${draft.metrics.maxWeftFloat}`);
  lines.push("");

  lines.push("[WEAVING]");
  lines.push(`Shafts=${draft.shafts}`);
  lines.push(`Treadles=${draft.treadles}`);
  lines.push("Rising Shed=yes");
  lines.push("");

  lines.push("[COLOR PALETTE]");
  lines.push(`Entries=${draft.palette.swatches.length}`);
  lines.push("Form=RGB");
  lines.push("Range=0,255");
  lines.push("");

  lines.push("[COLOR TABLE]");
  draft.palette.swatches.forEach((hex, idx) => {
    const [r, g, b] = hexToRgbTuple(hex);
    lines.push(`${idx + 1}=${r},${g},${b}`);
  });
  lines.push("");

  lines.push("[WARP]");
  lines.push(`Threads=${draft.warpEnds}`);
  lines.push("Units=centimeters");
  lines.push("Spacing=0.10");
  lines.push("Thickness=0.08");
  lines.push("");

  lines.push("[WEFT]");
  lines.push(`Threads=${draft.weftPicks}`);
  lines.push("Units=centimeters");
  lines.push("Spacing=0.10");
  lines.push("Thickness=0.08");
  lines.push("");

  lines.push("[THREADING]");
  draft.threading.forEach((shaft, idx) => {
    lines.push(`${idx + 1}=${shaft}`);
  });
  lines.push("");

  lines.push("[TIEUP]");
  for (let t = 0; t < draft.treadles; t++) {
    const raised: number[] = [];
    for (let s = 0; s < draft.shafts; s++) {
      if (draft.tieUp[s][t]) raised.push(s + 1);
    }
    lines.push(`${t + 1}=${raised.join(",")}`);
  }
  lines.push("");

  lines.push("[TREADLING]");
  draft.treadling.forEach((treadle, idx) => {
    lines.push(`${idx + 1}=${treadle}`);
  });
  lines.push("");

  lines.push("[WARP COLORS]");
  draft.warpColors.forEach((colorIdx, idx) => {
    lines.push(`${idx + 1}=${colorIdx}`);
  });
  lines.push("");

  lines.push("[WEFT COLORS]");
  draft.weftColors.forEach((colorIdx, idx) => {
    lines.push(`${idx + 1}=${colorIdx}`);
  });

  return lines.join("\n") + "\n";
}

export interface ParsedWifSummary {
  version: string;
  shafts: number;
  treadles: number;
  warpEnds: number;
  weftPicks: number;
  threading: number[];
  treadling: number[];
  tieUp: boolean[][];
  sections: string[];
}

/**
 * Deterministic parser for validating exported `.wif` v1.1 drafts round-trip.
 */
export function parseWif(raw: string): ParsedWifSummary {
  const sections: Record<string, Record<string, string>> = {};
  let current = "";
  for (const lineRaw of raw.split(/\r?\n/)) {
    const line = lineRaw.trim();
    if (!line || line.startsWith(";")) continue;
    if (line.startsWith("[") && line.endsWith("]")) {
      current = line.slice(1, -1).toUpperCase();
      sections[current] = sections[current] ?? {};
      continue;
    }
    const eq = line.indexOf("=");
    if (eq > 0 && current) {
      sections[current][line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }

  const shafts = Number(sections.WEAVING?.Shafts ?? 0);
  const treadles = Number(sections.WEAVING?.Treadles ?? 0);
  const warpEnds = Number(sections.WARP?.Threads ?? 0);
  const weftPicks = Number(sections.WEFT?.Threads ?? 0);

  const threading: number[] = [];
  for (let c = 1; c <= warpEnds; c++) {
    threading.push(Number(sections.THREADING?.[String(c)] ?? 0));
  }
  const treadling: number[] = [];
  for (let r = 1; r <= weftPicks; r++) {
    treadling.push(Number(sections.TREADLING?.[String(r)] ?? 0));
  }
  const tieUp = Array.from({ length: shafts }, () => Array<boolean>(treadles).fill(false));
  for (let t = 1; t <= treadles; t++) {
    const rawList = sections.TIEUP?.[String(t)] ?? "";
    if (!rawList) continue;
    for (const part of rawList.split(",")) {
      const s = Number(part.trim());
      if (s >= 1 && s <= shafts) {
        tieUp[s - 1][t - 1] = true;
      }
    }
  }

  return {
    version: sections.WIF?.Version ?? "",
    shafts,
    treadles,
    warpEnds,
    weftPicks,
    threading,
    treadling,
    tieUp,
    sections: Object.keys(sections),
  };
}
