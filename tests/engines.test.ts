import { describe, expect, it } from "vitest";
import {
  aggregateFftFrames,
  analyzeTextFormants,
  MUSEUM_PRESETS,
  sanitizeSpectrum16,
  SPECTRUM_BANDS,
} from "@/lib/spectrum";
import {
  ALL_WEAVE_STRUCTURES,
  computeDrawdown,
  generateWeavingDraft,
} from "@/lib/weaving";
import { parseWif, serializeWif } from "@/lib/wif";
import { renderTapestryWav } from "@/lib/audio-wav";
import { escapeXml, renderLoomCardSvg } from "@/lib/loom-card-svg";

describe("LoomVoice acoustic spectrum engine", () => {
  it("produces deterministic normalized 16-band formant spectra", () => {
    const a = analyzeTextFormants("Duérmete bajo la lluvia tibia");
    const b = analyzeTextFormants("Duérmete bajo la lluvia tibia");
    const c = analyzeTextFormants("Sharp crisp whistling sparks");
    expect(a.bands).toHaveLength(SPECTRUM_BANDS);
    expect(a).toEqual(b);
    expect(a.bands).not.toEqual(c.bands);
    for (const val of a.bands) {
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThanOrEqual(1);
    }
    expect(a.dominantHz).toBeGreaterThanOrEqual(80);
    expect(a.dominantHz).toBeLessThanOrEqual(1200);
    expect(a.melodyHz).toHaveLength(8);
  });

  it("aggregates raw Web Audio FFT frames cleanly", () => {
    const f1 = new Uint8Array(256).fill(18);
    f1[10] = 220;
    f1[25] = 175;
    const f2 = new Uint8Array(256).fill(12);
    f2[12] = 240;
    const prof = aggregateFftFrames([f1, f2], 48000);
    expect(prof.bands).toHaveLength(16);
    expect(Math.max(...prof.bands)).toBe(1);
    expect(prof.melodyHz).toHaveLength(8);
  });

  it("sanitizes untrusted spectrum payloads strictly", () => {
    expect(sanitizeSpectrum16([1, 2])).toBeNull();
    expect(sanitizeSpectrum16(new Array(16).fill(Number.NaN))).toBeNull();
    expect(sanitizeSpectrum16(new Array(16).fill("0.5"))).toBeNull();
    const clamped = sanitizeSpectrum16([-0.5, ...new Array(14).fill(0.42), 1.9]);
    expect(clamped).not.toBeNull();
    expect(clamped![0]).toBe(0);
    expect(clamped![15]).toBe(1);
  });
});

describe("LoomVoice handloom weaving draft engine", () => {
  it("satisfies exact drawdown identity and weaveability (maxFloat <= 5) across all structures and shafts", () => {
    const prof = analyzeTextFormants(MUSEUM_PRESETS[0].phrase);
    for (const shafts of [4, 8] as const) {
      for (const structure of ALL_WEAVE_STRUCTURES) {
        const draft = generateWeavingDraft(prof, {
          shafts,
          structure,
          paletteId: "oaxaca-cochineal",
        });
        expect(draft.shafts).toBe(shafts);
        expect(draft.threading).toHaveLength(draft.warpEnds);
        expect(draft.treadling).toHaveLength(draft.weftPicks);

        // Verify exact mathematical drawdown identity
        const recomputed = computeDrawdown(draft.threading, draft.tieUp, draft.treadling);
        expect(draft.drawdown).toEqual(recomputed);

        // Physical cloth must hold together on a real floor loom
        expect(draft.metrics.maxWarpFloat).toBeLessThanOrEqual(5);
        expect(draft.metrics.maxWeftFloat).toBeLessThanOrEqual(5);
        expect(draft.metrics.isStructurallyWeaveable).toBe(true);
        expect(draft.metrics.interlacingDensity).toBeGreaterThan(0);
      }
    }
  });
});

describe("LoomVoice exports (.wif v1.1, .wav PCM, XSS-safe SVG)", () => {
  it("round-trips valid .wif v1.1 draft structure accurately", () => {
    const prof = analyzeTextFormants(MUSEUM_PRESETS[1].phrase);
    const draft = generateWeavingDraft(prof, { shafts: 8, paletteId: "indigo-linen" });
    const wifText = serializeWif(draft, "Midnight Harbor Foghorn");
    const parsed = parseWif(wifText);

    expect(parsed.version).toBe("1.1");
    expect(parsed.shafts).toBe(8);
    expect(parsed.treadles).toBe(8);
    expect(parsed.warpEnds).toBe(draft.warpEnds);
    expect(parsed.weftPicks).toBe(draft.weftPicks);
    expect(parsed.threading).toEqual(draft.threading);
    expect(parsed.treadling).toEqual(draft.treadling);
    expect(parsed.tieUp).toEqual(draft.tieUp);
    expect(parsed.sections).toContain("COLOR TABLE");
    expect(parsed.sections).toContain("WARP COLORS");
    expect(parsed.sections).toContain("WEFT COLORS");
  });

  it("encodes valid RIFF/WAVE 16-bit mono PCM audio bytes", () => {
    const prof = analyzeTextFormants("Morning light");
    const wav = renderTapestryWav(prof.melodyHz, prof.bands, 22050);
    const header = String.fromCharCode(...wav.bytes.slice(0, 4));
    const waveTag = String.fromCharCode(...wav.bytes.slice(8, 12));
    const view = new DataView(wav.bytes.buffer);

    expect(header).toBe("RIFF");
    expect(waveTag).toBe("WAVE");
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(22050);
    expect(view.getUint16(34, true)).toBe(16);
    expect(wav.bytes.length).toBe(44 + wav.numSamples * 2);
  });

  it("escapes untrusted text strictly inside printable loom card SVG", () => {
    const prof = analyzeTextFormants("Test weave");
    const draft = generateWeavingDraft(prof, { shafts: 4, paletteId: "weld-slate" });
    const malicious = `<script>alert("xss")</script> & 'bad'`;
    const svg = renderLoomCardSvg(draft, {
      title: malicious,
      phrase: malicious,
      dominantHz: prof.dominantHz,
    });
    expect(svg).toContain('viewBox="0 0 ');
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    expect(escapeXml(malicious)).not.toContain("<");
  });
});
