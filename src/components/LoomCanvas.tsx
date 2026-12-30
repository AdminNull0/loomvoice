"use client";

import { useEffect, useRef, useState } from "react";
import type { WeavingDraft } from "@/lib/weaving";
import { strumSingleWarp } from "@/lib/audio-player";

export interface LoomBandItem {
  id: string;
  label?: string;
  draft: WeavingDraft;
  melodyHz: number[];
  bands: number[];
}

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function adjustRgb(rgb: [number, number, number], delta: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(rgb[0] + delta)}, ${clamp(rgb[1] + delta)}, ${clamp(rgb[2] + delta)})`;
}

export function LoomCanvas({
  draft,
  melodyHz,
  spectrumBands,
  bands,
  showDraftOverlay = false,
  activeWeftHighlight = -1,
  autoShuttle = false,
  compact = false,
  label = "Interactive woven tapestry canvas",
}: {
  draft?: WeavingDraft;
  melodyHz?: number[];
  spectrumBands?: number[];
  bands?: LoomBandItem[];
  showDraftOverlay?: boolean;
  activeWeftHighlight?: number;
  autoShuttle?: boolean;
  compact?: boolean;
  label?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredCol, setHoveredCol] = useState<number>(-1);
  const [shuttleRow, setShuttleRow] = useState<number>(-1);
  const [lastPluckedHz, setLastPluckedHz] = useState<number | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(compact ? 320 : 760);

  const items: LoomBandItem[] =
    bands && bands.length > 0
      ? bands
      : draft
        ? [
            {
              id: "studio-band",
              draft,
              melodyHz: melodyHz ?? [293.66, 369.99, 440, 587.33],
              bands: spectrumBands ?? [],
            },
          ]
        : [];

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 80) setContainerWidth(Math.floor(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!autoShuttle || compact || items.length === 0) {
      setShuttleRow(-1);
      return;
    }
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const totalPicks = items.reduce((sum, item) => sum + item.draft.weftPicks, 0);
    let r = 0;
    const id = window.setInterval(() => {
      r = (r + 1) % Math.max(1, totalPicks);
      setShuttleRow(r);
    }, 170);
    return () => window.clearInterval(id);
  }, [autoShuttle, compact, items.length]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || items.length === 0) return;

    const primary = items[0].draft;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const padX = compact ? 0 : 18;
    const padY = compact ? 0 : 16;
    const bandGap = compact ? 0 : 10;

    const showQuadrants = showDraftOverlay && !compact && items.length === 1;
    const extraCols = showQuadrants ? primary.treadles + 2 : 0;
    const extraRows = showQuadrants ? primary.shafts + 2 : 0;

    const maxCols = Math.max(...items.map((i) => i.draft.warpEnds)) + extraCols;
    const availW = Math.max(200, containerWidth - padX * 2);
    const cellW = Math.max(4, availW / maxCols);
    const cellH = compact ? Math.max(4, Math.min(9, cellW)) : Math.max(6, Math.min(16, cellW * 0.94));

    const totalClothRows = items.reduce((acc, i) => acc + i.draft.weftPicks, 0);
    const totalGaps = Math.max(0, items.length - 1) * bandGap;
    const logicalW = containerWidth;
    const logicalH = Math.ceil(padY * 2 + (totalClothRows + extraRows) * cellH + totalGaps);

    canvas.width = Math.floor(logicalW * dpr);
    canvas.height = Math.floor(logicalH * dpr);
    canvas.style.width = `${logicalW}px`;
    canvas.style.height = `${logicalH}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Unbleached linen backing ground
    ctx.fillStyle = "rgb(250, 247, 239)";
    ctx.fillRect(0, 0, logicalW, logicalH);

    // Subtle linen grid behind cloth
    const clothCols = primary.warpEnds;
    const totalGridW = (clothCols + extraCols) * cellW;
    const startX = Math.max(padX, (logicalW - totalGridW) / 2);
    let drawStartY = padY;

    if (showQuadrants) {
      // Top-left: Threading
      for (let s = 0; s < primary.shafts; s++) {
        for (let c = 0; c < primary.warpEnds; c++) {
          const x = startX + c * cellW;
          const y = drawStartY + s * cellH;
          const active = primary.threading[c] === s + 1;
          ctx.fillStyle = active ? "rgb(34, 57, 93)" : "rgb(241, 234, 220)";
          ctx.fillRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
          ctx.strokeStyle = "rgba(184, 169, 145, 0.55)";
          ctx.lineWidth = 0.6;
          ctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
        }
      }

      // Top-right: Tie-up matrix
      const tieX = startX + (primary.warpEnds + 2) * cellW;
      for (let s = 0; s < primary.shafts; s++) {
        for (let t = 0; t < primary.treadles; t++) {
          const x = tieX + t * cellW;
          const y = drawStartY + s * cellH;
          const raised = primary.tieUp[s][t];
          ctx.fillStyle = raised ? "rgb(43, 36, 29)" : "rgb(241, 234, 220)";
          ctx.fillRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
          ctx.strokeStyle = "rgba(184, 169, 145, 0.65)";
          ctx.lineWidth = 0.6;
          ctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
        }
      }

      drawStartY += (primary.shafts + 2) * cellH;
    }

    // Draw every woven band (real cylindrical over/under yarn shading!)
    let cursorY = drawStartY;
    let globalRow = 0;
    const effectiveHighlightRow = activeWeftHighlight >= 0 ? activeWeftHighlight : shuttleRow;

    items.forEach((item, bandIdx) => {
      const d = item.draft;
      const bandWidth = d.warpEnds * cellW;
      const bandX = showQuadrants ? startX : Math.max(padX, (logicalW - bandWidth) / 2);
      const rgbTable = d.palette.swatches.map(parseHexToRgb);

      // Drawdown cells with directional yarn shading
      for (let r = 0; r < d.weftPicks; r++) {
        const weftRgb = rgbTable[(d.weftColors[r] - 1) % rgbTable.length];
        const isRowActive =
          effectiveHighlightRow >= 0 &&
          (globalRow === effectiveHighlightRow ||
            (items.length === 1 && r % 8 === effectiveHighlightRow % 8 && activeWeftHighlight >= 0));

        for (let c = 0; c < d.warpEnds; c++) {
          const x = bandX + c * cellW;
          const y = cursorY + r * cellH;
          const warpRgb = rgbTable[(d.warpColors[c] - 1) % rgbTable.length];
          const warpUp = d.drawdown[r][c] === 1;
          const rgb = warpUp ? warpRgb : weftRgb;

          // Subtle physical yarn drop-under crevice
          ctx.fillStyle = adjustRgb(rgb, -28);
          ctx.fillRect(x, y, cellW, cellH);

          if (warpUp) {
            // Vertical rounded warp thread passing OVER weft
            const grad = ctx.createLinearGradient(x, y, x + cellW, y);
            grad.addColorStop(0, adjustRgb(rgb, -24));
            grad.addColorStop(0.28, adjustRgb(rgb, 14));
            grad.addColorStop(0.55, adjustRgb(rgb, 24));
            grad.addColorStop(0.82, adjustRgb(rgb, 2));
            grad.addColorStop(1, adjustRgb(rgb, -28));
            ctx.fillStyle = grad;
            ctx.fillRect(x + 0.5, y, Math.max(1, cellW - 1), cellH);

            // Subtle over-cross shadow at top/bottom when neighboring weft passes over
            if (r > 0 && d.drawdown[r - 1][c] === 0) {
              ctx.fillStyle = "rgba(28, 22, 16, 0.22)";
              ctx.fillRect(x + 0.5, y, cellW - 1, Math.min(2, cellH * 0.24));
            }
          } else {
            // Horizontal rounded weft thread passing OVER warp
            const grad = ctx.createLinearGradient(x, y, x, y + cellH);
            grad.addColorStop(0, adjustRgb(rgb, -22));
            grad.addColorStop(0.3, adjustRgb(rgb, 16));
            grad.addColorStop(0.58, adjustRgb(rgb, 22));
            grad.addColorStop(0.84, adjustRgb(rgb, 0));
            grad.addColorStop(1, adjustRgb(rgb, -28));
            ctx.fillStyle = grad;
            ctx.fillRect(x, y + 0.5, cellW, Math.max(1, cellH - 1));

            if (c > 0 && d.drawdown[r][c - 1] === 1) {
              ctx.fillStyle = "rgba(28, 22, 16, 0.22)";
              ctx.fillRect(x, y + 0.5, Math.min(2, cellW * 0.24), cellH - 1);
            }
          }

          if (hoveredCol === c && !compact) {
            ctx.fillStyle = "rgba(255, 252, 244, 0.26)";
            ctx.fillRect(x, y, cellW, cellH);
          }

          if (isRowActive && !compact) {
            ctx.fillStyle = "rgba(209, 156, 76, 0.28)";
            ctx.fillRect(x, y, cellW, cellH);
          }
        }
        globalRow++;
      }

      // Crisp selvedge hairline border around woven band
      if (!compact) {
        ctx.strokeStyle = "rgba(43, 36, 29, 0.35)";
        ctx.lineWidth = 1;
        ctx.strokeRect(bandX + 0.5, cursorY + 0.5, bandWidth - 1, d.weftPicks * cellH - 1);
      }

      // Optional Treadling quadrant (right of cloth) when single-band overlay is open
      if (showQuadrants && bandIdx === 0) {
        const treadX = startX + (d.warpEnds + 2) * cellW;
        for (let r = 0; r < d.weftPicks; r++) {
          for (let t = 0; t < d.treadles; t++) {
            const x = treadX + t * cellW;
            const y = cursorY + r * cellH;
            const active = d.treadling[r] === t + 1;
            ctx.fillStyle = active ? "rgb(34, 57, 93)" : "rgb(241, 234, 220)";
            ctx.fillRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
            ctx.strokeStyle = "rgba(184, 169, 145, 0.55)";
            ctx.lineWidth = 0.6;
            ctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
          }
        }
      }

      cursorY += d.weftPicks * cellH + bandGap;
    });
  }, [items, containerWidth, showDraftOverlay, hoveredCol, shuttleRow, activeWeftHighlight, compact]);

  const handlePointer = (clientX: number, shouldPluck: boolean) => {
    if (compact || items.length === 0 || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const relX = (clientX - rect.left) / Math.max(1, rect.width);
    const colCount = items[0].draft.warpEnds;
    const col = Math.max(0, Math.min(colCount - 1, Math.floor(relX * colCount)));
    if (col !== hoveredCol) {
      setHoveredCol(col);
      if (shouldPluck) {
        const hz = items[0].melodyHz[col % items[0].melodyHz.length] ?? 293.66;
        const energy = items[0].bands[col % Math.max(1, items[0].bands.length)] ?? 0.65;
        strumSingleWarp(hz, energy);
        setLastPluckedHz(hz);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (compact || items.length === 0) return;
    const colCount = items[0].draft.warpEnds;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = (hoveredCol + 1 + colCount) % colCount;
      setHoveredCol(next);
      const hz = items[0].melodyHz[next % items[0].melodyHz.length] ?? 293.66;
      strumSingleWarp(hz, 0.72);
      setLastPluckedHz(hz);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const next = (hoveredCol - 1 + colCount) % colCount;
      setHoveredCol(next);
      const hz = items[0].melodyHz[next % items[0].melodyHz.length] ?? 293.66;
      strumSingleWarp(hz, 0.72);
      setLastPluckedHz(hz);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      const col = Math.max(0, hoveredCol);
      const hz = items[0].melodyHz[col % items[0].melodyHz.length] ?? 293.66;
      strumSingleWarp(hz, 0.8);
      setLastPluckedHz(hz);
    }
  };

  return (
    <div ref={containerRef} className="w-full relative">
      <canvas
        ref={canvasRef}
        role={compact ? "img" : "application"}
        aria-label={label}
        tabIndex={compact ? undefined : 0}
        onPointerMove={(e) => handlePointer(e.clientX, e.buttons === 1)}
        onPointerDown={(e) => handlePointer(e.clientX, true)}
        onPointerLeave={() => setHoveredCol(-1)}
        onKeyDown={handleKeyDown}
        className={`block w-full rounded-[var(--radius-inner)] ${
          compact ? "" : "cursor-crosshair border border-border-hairline"
        }`}
      />
      {!compact && lastPluckedHz !== null && (
        <span
          aria-live="polite"
          className="sr-only"
        >
          Plucked warp thread at {lastPluckedHz.toFixed(1)} Hz
        </span>
      )}
    </div>
  );
}
