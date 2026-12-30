/**
 * XSS-Safe Printable Handloom Keepsake Card SVG Generator.
 *
 * Produces a crisp 4-quadrant Threading / Tie-Up / Treadling / Drawdown archival
 * card with escaped XML text, natural-dye swatch legend, and structural float metrics.
 */

import type { WeavingDraft } from "./weaving";

export function escapeXml(input: string): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export interface LoomCardOptions {
  title: string;
  phrase?: string;
  dominantHz: number;
  shareUrl?: string;
}

export function renderLoomCardSvg(draft: WeavingDraft, opts: LoomCardOptions): string {
  const safeTitle = escapeXml((opts.title || "LoomVoice Tapestry").slice(0, 64));
  const safePhrase = escapeXml((opts.phrase || "").slice(0, 96));
  const safeStruct = escapeXml(draft.structure);
  const safePalette = escapeXml(draft.palette.name);
  const safeUrl = escapeXml((opts.shareUrl || "loomvoice.amplifyapp.com").slice(0, 80));

  const cell = draft.shafts === 8 ? 11 : 15;
  const originX = 56;
  const threadingY = 128;
  const tieUpX = originX + draft.warpEnds * cell + 18;
  const drawdownY = threadingY + draft.shafts * cell + 18;
  const drawW = draft.warpEnds * cell;
  const drawH = draft.weftPicks * cell;
  const tieW = draft.treadles * cell;
  const cardW = Math.max(760, tieUpX + tieW + 56);
  const cardH = drawdownY + drawH + 168;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cardW} ${cardH}" role="img" aria-label="${safeTitle} weaving draft card">`
  );
  parts.push(`<title>${safeTitle} — LoomVoice Handloom Draft</title>`);
  parts.push(`<rect width="${cardW}" height="${cardH}" fill="#f5efe4"/>`);
  parts.push(`<rect x="18" y="18" width="${cardW - 36}" height="${cardH - 36}" fill="#fbf8f1" stroke="#d5cab7" stroke-width="1"/>`);

  // Header
  parts.push(`<text x="56" y="62" font-family="Georgia, serif" font-size="28" fill="#2b241d">${safeTitle}</text>`);
  parts.push(
    `<text x="56" y="88" font-family="monospace" font-size="11" letter-spacing="1.2" fill="#6b5e4f">${safeStruct.toUpperCase()}  |  ${draft.shafts}-SHAFT  |  ${opts.dominantHz.toFixed(1)} HZ  |  ${safePalette.toUpperCase()}</text>`
  );
  if (safePhrase) {
    parts.push(`<text x="56" y="109" font-family="Georgia, serif" font-style="italic" font-size="13" fill="#4f4539">&ldquo;${safePhrase}&rdquo;</text>`);
  }

  // Threading grid (top-left)
  for (let s = 0; s < draft.shafts; s++) {
    for (let c = 0; c < draft.warpEnds; c++) {
      const active = draft.threading[c] === s + 1;
      parts.push(
        `<rect x="${originX + c * cell}" y="${threadingY + s * cell}" width="${cell}" height="${cell}" fill="${active ? "#22395d" : "#f1eadc"}" stroke="#d5cab7" stroke-width="0.6"/>`
      );
    }
  }

  // Tie-up grid (top-right)
  for (let s = 0; s < draft.shafts; s++) {
    for (let t = 0; t < draft.treadles; t++) {
      const raised = draft.tieUp[s][t];
      parts.push(
        `<rect x="${tieUpX + t * cell}" y="${threadingY + s * cell}" width="${cell}" height="${cell}" fill="${raised ? "#2b241d" : "#f1eadc"}" stroke="#d5cab7" stroke-width="0.6"/>`
      );
    }
  }

  // Drawdown cloth (bottom-left)
  for (let r = 0; r < draft.weftPicks; r++) {
    const weftHex = draft.palette.swatches[(draft.weftColors[r] - 1) % draft.palette.swatches.length];
    for (let c = 0; c < draft.warpEnds; c++) {
      const warpHex = draft.palette.swatches[(draft.warpColors[c] - 1) % draft.palette.swatches.length];
      const fill = draft.drawdown[r][c] === 1 ? warpHex : weftHex;
      parts.push(
        `<rect x="${originX + c * cell}" y="${drawdownY + r * cell}" width="${cell}" height="${cell}" fill="${fill}" stroke="#dfd6c5" stroke-width="0.3"/>`
      );
    }
  }
  parts.push(`<rect x="${originX}" y="${drawdownY}" width="${drawW}" height="${drawH}" fill="none" stroke="#2b241d" stroke-width="0.9"/>`);

  // Treadling grid (bottom-right)
  for (let r = 0; r < draft.weftPicks; r++) {
    for (let t = 0; t < draft.treadles; t++) {
      const active = draft.treadling[r] === t + 1;
      parts.push(
        `<rect x="${tieUpX + t * cell}" y="${drawdownY + r * cell}" width="${cell}" height="${cell}" fill="${active ? "#22395d" : "#f1eadc"}" stroke="#d5cab7" stroke-width="0.6"/>`
      );
    }
  }

  // Natural-dye legend + structural integrity footer
  const footY = drawdownY + drawH + 38;
  parts.push(`<line x1="56" y1="${footY - 14}" x2="${cardW - 56}" y2="${footY - 14}" stroke="#d5cab7" stroke-width="1"/>`);
  draft.palette.swatches.forEach((hex, idx) => {
    const sx = 56 + idx * 108;
    parts.push(`<rect x="${sx}" y="${footY}" width="18" height="18" fill="${hex}" stroke="#b9ad99" stroke-width="0.7"/>`);
    parts.push(
      `<text x="${sx + 24}" y="${footY + 13}" font-family="monospace" font-size="10" fill="#4f4539">${escapeXml(draft.palette.swatchNames[idx])}</text>`
    );
  });

  const statY = footY + 52;
  parts.push(
    `<text x="56" y="${statY}" font-family="monospace" font-size="11" fill="#2b241d">MAX WARP FLOAT: ${draft.metrics.maxWarpFloat}   MAX WEFT FLOAT: ${draft.metrics.maxWeftFloat}   INTERLACING: ${(draft.metrics.interlacingDensity * 100).toFixed(1)}%   WEAVEABLE: ${draft.metrics.isStructurallyWeaveable ? "YES" : "REVIEW"}</text>`
  );
  parts.push(
    `<text x="56" y="${statY + 26}" font-family="monospace" font-size="10" fill="#6b5e4f">WOVEN WITH LOOMVOICE  ·  AWS AMPLIFY GEN 3 BASIC ($0.00/MO)  ·  ${safeUrl}</text>`
  );
  parts.push("</svg>");
  return parts.join("\n");
}
