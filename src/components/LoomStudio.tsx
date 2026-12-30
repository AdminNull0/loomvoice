"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  AudioWaveform,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  FileCode2,
  Grid2x2,
  Mic,
  Play,
  Square,
  Volume2,
  Waves,
} from "lucide-react";
import {
  analyzeTextFormants,
  MUSEUM_PRESETS,
  type SpectrumProfile,
} from "@/lib/spectrum";
import {
  ALL_WEAVE_STRUCTURES,
  DYE_PALETTES,
  generateWeavingDraft,
  type DyePaletteId,
  type ShaftCount,
  type WeaveStructure,
} from "@/lib/weaving";
import { serializeWif } from "@/lib/wif";
import { renderTapestryWav } from "@/lib/audio-wav";
import { renderLoomCardSvg } from "@/lib/loom-card-svg";
import {
  startMicSpectrumCapture,
  strumMelodySequence,
  triggerFileDownload,
  type LiveMicCaptureHandle,
} from "@/lib/audio-player";
import { LoomCanvas } from "./LoomCanvas";
import { CommandPalette, type PaletteAction } from "./CommandPalette";
import { slugifyFilename, type ResonantMatch } from "@/lib/shared-types";

const DEFAULT_PHRASE =
  "Abuela sang under the Oaxaca rain while the loom kept time.";

const PALETTE_LIST = Object.values(DYE_PALETTES);

export function LoomStudio() {
  const [inputMode, setInputMode] = useState<"phrase" | "voice" | "presets">("phrase");
  const [phrase, setPhrase] = useState(DEFAULT_PHRASE);
  const [sourceMode, setSourceMode] = useState<"voice" | "text" | "preset">("text");
  const [voiceProfile, setVoiceProfile] = useState<SpectrumProfile | null>(null);
  const [recording, setRecording] = useState(false);
  const [recProgress, setRecProgress] = useState(0);
  const [liveBands, setLiveBands] = useState<number[]>(() => Array(16).fill(0.14));
  const [micError, setMicError] = useState("");
  const micHandleRef = useRef<LiveMicCaptureHandle | null>(null);

  const [shafts, setShafts] = useState<ShaftCount>(8);
  const [paletteId, setPaletteId] = useState<DyePaletteId>("oaxaca-cochineal");
  const [structure, setStructure] = useState<WeaveStructure>("Rosepath Overshot");
  const [warpEnds, setWarpEnds] = useState<number>(48);
  const [showDraftOverlay, setShowDraftOverlay] = useState(false);
  const [autoShuttle, setAutoShuttle] = useState(false);
  const [activeWeftRow, setActiveWeftRow] = useState(-1);
  const stopStrumRef = useRef<(() => void) | null>(null);

  // Cloud save drawer
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveTitle, setSaveTitle] = useState("Oaxaca Rain Tapestry");
  const [saveStory, setSaveStory] = useState(
    "A spoken keepsake translated into an 8-shaft handloom draft."
  );
  const [saveAuthor, setSaveAuthor] = useState("Anonymous Weaver");
  const [openToInvite, setOpenToInvite] = useState(true);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedResult, setSavedResult] = useState<{
    slug: string;
    inviteCode: string | null;
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Live pgvector resonance state (honest — never fakes matches)
  const [backendConfigured, setBackendConfigured] = useState<boolean | null>(null);
  const [resonantMatches, setResonantMatches] = useState<ResonantMatch[]>([]);
  const [commandOpen, setCommandOpen] = useState(false);
  const [exportNotice, setExportNotice] = useState("");

  const activeProfile: SpectrumProfile = useMemo(() => {
    if (sourceMode === "voice" && voiceProfile) return voiceProfile;
    return analyzeTextFormants(phrase);
  }, [sourceMode, voiceProfile, phrase]);

  const draft = useMemo(
    () =>
      generateWeavingDraft(activeProfile, {
        shafts,
        paletteId,
        structure,
        warpEnds,
        weftPicks: shafts === 8 ? 32 : 24,
      }),
    [activeProfile, shafts, paletteId, structure, warpEnds]
  );

  // Check backend status and wire Cmd/Ctrl+K command palette
  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setBackendConfigured(Boolean(d?.backendConfigured)))
      .catch(() => setBackendConfigured(false));

    const onOpenCmd = () => setCommandOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener("loomvoice:open-command", onOpenCmd);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("loomvoice:open-command", onOpenCmd);
      window.removeEventListener("keydown", onKeyDown);
      stopStrumRef.current?.();
      micHandleRef.current?.stop();
    };
  }, []);

  // Debounced real pgvector similarity search when connected to Amplify Postgres 17
  useEffect(() => {
    if (!backendConfigured) return;
    const timer = window.setTimeout(() => {
      fetch("/api/resonant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spectrum16: activeProfile.bands, limit: 3 }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.matches)) {
            setResonantMatches(d.matches);
          }
        })
        .catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [backendConfigured, activeProfile.bands]);

  const showToast = useCallback((msg: string) => {
    setExportNotice(msg);
    window.setTimeout(() => setExportNotice(""), 2600);
  }, []);

  const handleStrum = useCallback(() => {
    stopStrumRef.current?.();
    stopStrumRef.current = strumMelodySequence(
      activeProfile.melodyHz,
      activeProfile.bands,
      (step) => setActiveWeftRow(step)
    );
  }, [activeProfile.melodyHz, activeProfile.bands]);

  const handleExportWif = useCallback(() => {
    const content = serializeWif(draft, saveTitle || "LoomVoice Tapestry");
    triggerFileDownload(
      `${slugifyFilename(saveTitle)}.wif`,
      content,
      "text/plain;charset=utf-8"
    );
    showToast("Downloaded real .WIF v1.1 handloom draft.");
  }, [draft, saveTitle, showToast]);

  const handleExportWav = useCallback(() => {
    const wav = renderTapestryWav(activeProfile.melodyHz, activeProfile.bands);
    triggerFileDownload(
      `${slugifyFilename(saveTitle)}.wav`,
      wav.bytes as unknown as BlobPart,
      "audio/wav"
    );
    showToast(`Downloaded ${wav.durationSeconds}s 16-bit PCM .WAV audio.`);
  }, [activeProfile.melodyHz, activeProfile.bands, saveTitle, showToast]);

  const handleExportSvg = useCallback(() => {
    const svg = renderLoomCardSvg(draft, {
      title: saveTitle || "LoomVoice Tapestry",
      phrase: sourceMode === "voice" ? "Captured live voice spectrum" : phrase,
      dominantHz: activeProfile.dominantHz,
    });
    triggerFileDownload(
      `${slugifyFilename(saveTitle)}-loom-card.svg`,
      svg,
      "image/svg+xml;charset=utf-8"
    );
    showToast("Downloaded printable archival loom card .SVG.");
  }, [draft, saveTitle, sourceMode, phrase, activeProfile.dominantHz, showToast]);

  const startVoiceRecording = async () => {
    setMicError("");
    setRecording(true);
    setRecProgress(0);
    try {
      const handle = await startMicSpectrumCapture(5000, (bands, progress) => {
        setLiveBands(bands);
        setRecProgress(progress);
      });
      micHandleRef.current = handle;
      const result = await handle.promise;
      setVoiceProfile(result);
      setSourceMode("voice");
      setRecording(false);
      setRecProgress(1);
      showToast(`Captured voice signature at ${result.dominantHz.toFixed(1)} Hz (local only).`);
    } catch (err) {
      setRecording(false);
      setMicError(
        err instanceof Error
          ? err.message
          : "Microphone access was denied. Use Phrase or Museum Presets instead."
      );
    }
  };

  const applyPreset = (presetId: string) => {
    const p = MUSEUM_PRESETS.find((m) => m.id === presetId);
    if (!p) return;
    setPhrase(p.phrase);
    setSaveTitle(p.title);
    setSaveStory(p.story);
    setPaletteId(p.palette);
    setShafts(p.shafts);
    setSourceMode("preset");
    setVoiceProfile(null);
    setInputMode("presets");
    showToast(`Loaded "${p.title}" onto the loom.`);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError("");
    setSaveBusy(true);
    try {
      const res = await fetch("/api/tapestries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: saveTitle.trim(),
          story: saveStory.trim(),
          shafts,
          palette: paletteId,
          visibility: "public",
          openToInvite,
          contributorName: saveAuthor.trim() || "Anonymous Weaver",
          sourceMode,
          phraseExcerpt:
            sourceMode === "voice"
              ? `Live voice signature (${activeProfile.timbreLabel})`
              : phrase.trim().slice(0, 160),
          weaveStructure: draft.structure,
          warpDensity: draft.warpEnds,
          dominantHz: activeProfile.dominantHz,
          spectrum16: activeProfile.bands,
          draftMeta: {
            timbreLabel: activeProfile.timbreLabel,
            entropy: activeProfile.entropy,
            centroid: activeProfile.centroid,
            maxWarpFloat: draft.metrics.maxWarpFloat,
            maxWeftFloat: draft.metrics.maxWeftFloat,
            interlacingDensity: draft.metrics.interlacingDensity,
          },
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        slug?: string;
        inviteCode?: string | null;
        error?: string;
      };
      if (!res.ok || !body.slug) {
        setSaveError(body.error ?? "Could not save tapestry to Amplify PostgreSQL.");
        return;
      }
      setSavedResult({ slug: body.slug, inviteCode: body.inviteCode ?? null });
    } catch {
      setSaveError("Network error while reaching AWS Amplify Data API.");
    } finally {
      setSaveBusy(false);
    }
  };

  const copyInviteCode = async () => {
    if (!savedResult?.inviteCode) return;
    await navigator.clipboard.writeText(savedResult.inviteCode).catch(() => {});
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 1800);
  };

  const paletteActions: PaletteAction[] = useMemo(
    () => [
      { id: "strum", label: "Strum woven tapestry", category: "Playback", shortcut: "Space", run: handleStrum },
      { id: "draft", label: showDraftOverlay ? "Hide 4-quadrant draft overlay" : "Show 4-quadrant handloom draft", category: "View", run: () => setShowDraftOverlay((v) => !v) },
      { id: "wif", label: "Download .WIF v1.1 CAD file", category: "Export", run: handleExportWif },
      { id: "wav", label: "Download 16-bit .WAV audio", category: "Export", run: handleExportWav },
      { id: "svg", label: "Download printable loom card .SVG", category: "Export", run: handleExportSvg },
      ...MUSEUM_PRESETS.map((p) => ({
        id: `preset-${p.id}`,
        label: `Load preset: ${p.title}`,
        category: "Presets",
        run: () => applyPreset(p.id),
      })),
      ...ALL_WEAVE_STRUCTURES.map((s) => ({
        id: `struct-${s}`,
        label: `Weave structure: ${s}`,
        category: "Loom",
        run: () => setStructure(s),
      })),
    ],
    [handleStrum, showDraftOverlay, handleExportWif, handleExportWav, handleExportSvg]
  );

  const displayedSpectrum = recording ? liveBands : activeProfile.bands;

  return (
    <>
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 pb-16">
        {/* Asymmetric 2-Column Atelier Workbench */}
        <div className="grid grid-cols-1 lg:grid-cols-[364px_minmax(0,1fr)] gap-6 items-start">
          {/* LEFT RAIL: Tactile Instrument Controls */}
          <aside
            aria-label="Loom controls"
            className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised p-5 flex flex-col gap-6"
          >
            {/* 01 · Acoustic Input */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="m-0 font-mono text-[11px] uppercase tracking-wider text-text-muted">
                  01 · Acoustic Input
                </h2>
                <span className="font-mono text-[11px] text-accent-indigo tabular-nums">
                  {activeProfile.timbreLabel}
                </span>
              </div>

              <div
                role="tablist"
                aria-label="Input mode"
                className="grid grid-cols-3 gap-1 p-1 rounded-[var(--radius-inner)] border border-border-hairline bg-surface-inset mb-3"
              >
                {[
                  { id: "phrase", label: "Phrase", icon: AudioWaveform },
                  { id: "voice", label: "Voice Mic", icon: Mic },
                  { id: "presets", label: "Presets", icon: Waves },
                ].map(({ id, label, icon: Icon }) => {
                  const selected = inputMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setInputMode(id as "phrase" | "voice" | "presets")}
                      className={`min-h-10 px-2 rounded-[var(--radius-control)] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer atelier-press ${
                        selected
                          ? "bg-surface-raised text-accent-indigo border border-border-strong"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {inputMode === "phrase" && (
                <div className="flex flex-col gap-2">
                  <label htmlFor="loom-phrase" className="text-xs text-text-secondary">
                    Type a memory, lullaby line, or name — formants re-weave live:
                  </label>
                  <textarea
                    id="loom-phrase"
                    rows={3}
                    maxLength={160}
                    value={phrase}
                    onChange={(e) => {
                      setPhrase(e.target.value);
                      setSourceMode("text");
                      setVoiceProfile(null);
                    }}
                    className="w-full rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas px-3 py-2.5 text-sm text-text-primary resize-none leading-relaxed"
                    placeholder="Speak a line into thread…"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-text-muted tabular-nums">
                    <span>Deterministic 16-band formants</span>
                    <span>{phrase.length}/160</span>
                  </div>
                </div>
              )}

              {inputMode === "voice" && (
                <div className="flex flex-col gap-3 rounded-[var(--radius-inner)] border border-border-hairline bg-surface-canvas p-3.5">
                  <p className="m-0 text-xs text-text-secondary leading-relaxed">
                    Record up to 5 seconds from your microphone. Raw audio never leaves your device — only the 16-band harmonic profile is used.
                  </p>
                  <div className="flex items-center gap-2">
                    {!recording ? (
                      <button
                        type="button"
                        onClick={startVoiceRecording}
                        className="flex-1 min-h-11 px-4 rounded-[var(--radius-control)] bg-accent-cochineal text-text-inverse text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer atelier-press"
                      >
                        <Mic className="w-4 h-4" aria-hidden="true" />
                        Capture 5s Voice
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => micHandleRef.current?.stop()}
                        className="flex-1 min-h-11 px-4 rounded-[var(--radius-control)] bg-accent-indigo text-text-inverse text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer atelier-press"
                      >
                        <Square className="w-3.5 h-3.5" aria-hidden="true" />
                        Stop ({Math.round(recProgress * 5)}s / 5s)
                      </button>
                    )}
                  </div>
                  {micError && (
                    <p role="alert" className="m-0 text-xs text-accent-cochineal">
                      {micError}
                    </p>
                  )}
                </div>
              )}

              {inputMode === "presets" && (
                <div className="flex flex-col gap-2">
                  {MUSEUM_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id)}
                      className="text-start p-3 rounded-[var(--radius-inner)] border border-border-hairline bg-surface-canvas hover:border-border-strong cursor-pointer atelier-press"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-text-primary">
                          {preset.title}
                        </span>
                        <span className="font-mono text-[10px] text-text-muted tabular-nums">
                          {preset.shafts}-shaft
                        </span>
                      </div>
                      <p className="mt-1 mb-0 text-xs text-text-muted leading-snug">
                        {preset.story}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <hr className="m-0 border-0 border-t border-border-hairline" />

            {/* 02 · Loom Mechanics */}
            <section className="flex flex-col gap-4">
              <h2 className="m-0 font-mono text-[11px] uppercase tracking-wider text-text-muted">
                02 · Loom Mechanics
              </h2>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-text-secondary">
                  Floor loom shafts
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([4, 8] as ShaftCount[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setShafts(s)}
                      className={`min-h-10 rounded-[var(--radius-control)] border text-xs font-semibold tabular-nums cursor-pointer atelier-press ${
                        shafts === s
                          ? "border-accent-indigo bg-surface-indigo-tint text-accent-indigo"
                          : "border-border-hairline bg-surface-canvas text-text-secondary hover:border-border-strong"
                      }`}
                    >
                      {s}-Shaft Loom
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1.5 text-xs font-medium text-text-secondary">
                Weave structure
                <select
                  value={structure}
                  onChange={(e) => setStructure(e.target.value as WeaveStructure)}
                  className="min-h-11 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-sm text-text-primary cursor-pointer"
                >
                  {ALL_WEAVE_STRUCTURES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="warp-density" className="font-medium text-text-secondary">
                    Warp ends density
                  </label>
                  <span className="font-mono text-text-primary tabular-nums">
                    {warpEnds} ends
                  </span>
                </div>
                <input
                  id="warp-density"
                  type="range"
                  min={24}
                  max={64}
                  step={4}
                  value={warpEnds}
                  onChange={(e) => setWarpEnds(Number(e.target.value))}
                  className="loom-range"
                />
              </div>
            </section>

            <hr className="m-0 border-0 border-t border-border-hairline" />

            {/* 03 · Natural Dye Vat */}
            <section className="flex flex-col gap-2.5">
              <h2 className="m-0 font-mono text-[11px] uppercase tracking-wider text-text-muted">
                03 · Natural Dye Vat
              </h2>
              <div className="flex flex-col gap-2">
                {PALETTE_LIST.map((pal) => {
                  const active = pal.id === paletteId;
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() => setPaletteId(pal.id)}
                      className={`p-2.5 rounded-[var(--radius-inner)] border text-start cursor-pointer atelier-press ${
                        active
                          ? "border-accent-indigo bg-surface-raised ring-1 ring-accent-indigo"
                          : "border-border-hairline bg-surface-canvas hover:border-border-strong"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-semibold text-text-primary">
                          {pal.name}
                        </span>
                        <span className="text-[10px] text-text-muted">{pal.origin}</span>
                      </div>
                      <div className="flex gap-1" aria-hidden="true">
                        {pal.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="h-3 flex-1 rounded-[2px] border border-border-strong/50"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </aside>

          {/* RIGHT STAGE: Interactive Loom Canvas & Exports */}
          <div className="flex flex-col gap-5 min-w-0">
            <section className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised overflow-hidden">
              {/* Stage Toolbar */}
              <div className="px-4 sm:px-5 py-3 border-b border-border-hairline flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="m-0 font-mono text-[11px] uppercase tracking-wider text-text-muted">
                    {draft.structure} · {draft.shafts}-Shaft · {draft.warpEnds}×{draft.weftPicks}
                  </p>
                  <p className="m-0 text-xs text-text-secondary leading-snug">
                    Drag across warp threads or press Arrow keys &amp; Space to strum the cloth
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleStrum}
                    className="min-h-10 px-3.5 rounded-[var(--radius-control)] bg-accent-indigo text-text-inverse text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-accent-indigo-hover cursor-pointer atelier-press"
                  >
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Strum
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDraftOverlay((v) => !v)}
                    aria-pressed={showDraftOverlay}
                    className={`min-h-10 px-3 rounded-[var(--radius-control)] border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer atelier-press ${
                      showDraftOverlay
                        ? "border-accent-indigo bg-surface-indigo-tint text-accent-indigo"
                        : "border-border-hairline bg-surface-canvas text-text-secondary hover:border-border-strong"
                    }`}
                  >
                    <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {showDraftOverlay ? "Draft Shown" : "Show Draft"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoShuttle((v) => !v)}
                    aria-pressed={autoShuttle}
                    className={`min-h-10 px-3 rounded-[var(--radius-control)] border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer atelier-press ${
                      autoShuttle
                        ? "border-accent-ochre bg-surface-ochre-tint text-text-primary"
                        : "border-border-hairline bg-surface-canvas text-text-secondary hover:border-border-strong"
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Shuttle
                  </button>
                </div>
              </div>

              {/* Interactive Woven Cloth */}
              <div className="p-4 sm:p-5 bg-surface-canvas/60">
                <LoomCanvas
                  draft={draft}
                  melodyHz={activeProfile.melodyHz}
                  spectrumBands={activeProfile.bands}
                  showDraftOverlay={showDraftOverlay}
                  activeWeftHighlight={activeWeftRow}
                  autoShuttle={autoShuttle}
                  label={`${draft.structure} woven cloth generated from ${sourceMode} input`}
                />

                {/* 16-Band Live Harmonic Spectrum Ribbon */}
                <div className="mt-4 pt-3 border-t border-border-hairline">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-text-muted mb-2">
                    <span>16-Band Harmonic Fingerprint (pgvector embedding)</span>
                    <span className="tabular-nums whitespace-nowrap">85 Hz — 3.8 kHz</span>
                  </div>
                  <div
                    className="grid grid-cols-16 gap-1 h-12 items-end"
                    role="img"
                    aria-label="16-band normalized acoustic spectrum"
                  >
                    {displayedSpectrum.map((v, idx) => (
                      <div
                        key={idx}
                        className="rounded-t-[2px] bg-accent-indigo/85 origin-bottom"
                        style={{
                          height: `${Math.max(10, Math.round(v * 100))}%`,
                          opacity: 0.45 + v * 0.55,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Hairline 4-Metric Telemetry Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-border-hairline bg-surface-raised">
                <div className="px-4 py-3.5 border-e border-b sm:border-b-0 border-border-hairline">
                  <p className="m-0 font-mono text-[10px] uppercase tracking-wider text-text-muted">
                    Dominant Pitch
                  </p>
                  <p className="mt-1 mb-0 font-mono text-lg font-medium text-text-primary tabular-nums">
                    {activeProfile.dominantHz.toFixed(1)} <span className="text-xs text-text-muted">Hz</span>
                  </p>
                </div>
                <div className="px-4 py-3.5 border-b sm:border-b-0 sm:border-e border-border-hairline">
                  <p className="m-0 font-mono text-[10px] uppercase tracking-wider text-text-muted">
                    Max Yarn Float
                  </p>
                  <p className="mt-1 mb-0 font-mono text-lg font-medium text-text-primary tabular-nums">
                    {Math.max(draft.metrics.maxWarpFloat, draft.metrics.maxWeftFloat)}
                    <span className="ms-2 text-[11px] font-sans font-semibold text-accent-sage">
                      {draft.metrics.isStructurallyWeaveable ? "Weaveable" : "Review"}
                    </span>
                  </p>
                </div>
                <div className="px-4 py-3.5 border-e border-border-hairline">
                  <p className="m-0 font-mono text-[10px] uppercase tracking-wider text-text-muted">
                    Interlacing Ratio
                  </p>
                  <p className="mt-1 mb-0 font-mono text-lg font-medium text-text-primary tabular-nums">
                    {(draft.metrics.interlacingDensity * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="px-4 py-3.5">
                  <p className="m-0 font-mono text-[10px] uppercase tracking-wider text-text-muted">
                    AWS Amplify Cost
                  </p>
                  <p className="mt-1 mb-0 font-mono text-lg font-medium text-accent-sage tabular-nums">
                    $0.00<span className="text-xs text-text-muted">/mo</span>
                  </p>
                </div>
              </div>
            </section>

            {/* Export & Cloud Heirloom Action Bar */}
            <section className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised p-4 sm:p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportWif}
                    className="min-h-11 px-3.5 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-xs font-semibold text-text-primary inline-flex items-center gap-2 hover:bg-surface-inset cursor-pointer atelier-press"
                  >
                    <FileCode2 className="w-4 h-4 text-accent-indigo" aria-hidden="true" />
                    Export .WIF v1.1
                  </button>
                  <button
                    type="button"
                    onClick={handleExportWav}
                    className="min-h-11 px-3.5 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-xs font-semibold text-text-primary inline-flex items-center gap-2 hover:bg-surface-inset cursor-pointer atelier-press"
                  >
                    <Download className="w-4 h-4 text-accent-indigo" aria-hidden="true" />
                    Export .WAV
                  </button>
                  <button
                    type="button"
                    onClick={handleExportSvg}
                    className="min-h-11 px-3.5 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-xs font-semibold text-text-primary inline-flex items-center gap-2 hover:bg-surface-inset cursor-pointer atelier-press"
                  >
                    <Grid2x2 className="w-4 h-4 text-accent-indigo" aria-hidden="true" />
                    Loom Card .SVG
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSaveOpen((v) => !v);
                    setSavedResult(null);
                    setSaveError("");
                  }}
                  className="min-h-11 px-4 rounded-[var(--radius-control)] bg-accent-cochineal text-text-inverse text-xs font-semibold inline-flex items-center gap-2 cursor-pointer atelier-press"
                >
                  <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                  Save to Family Heirloom
                </button>
              </div>

              {exportNotice && (
                <p role="status" className="m-0 text-xs font-medium text-accent-sage">
                  {exportNotice}
                </p>
              )}

              {saveOpen && (
                <div className="pt-4 border-t border-border-hairline">
                  {savedResult ? (
                    <div className="rounded-[var(--radius-inner)] border border-accent-sage/40 bg-surface-sage-tint p-4 flex flex-col gap-3">
                      <p className="m-0 text-sm font-semibold text-text-primary">
                        Tapestry woven into AWS Amplify PostgreSQL 17.
                      </p>
                      {savedResult.inviteCode && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-text-secondary">
                            One-time Family Co-Weave Code (store this safely):
                          </span>
                          <code className="px-2.5 py-1 rounded-[var(--radius-cell)] bg-surface-raised border border-border-strong font-mono text-sm text-accent-indigo">
                            {savedResult.inviteCode}
                          </code>
                          <button
                            type="button"
                            onClick={copyInviteCode}
                            className="min-h-9 px-2.5 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedInvite ? <Check className="w-3.5 h-3.5 text-accent-sage" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedInvite ? "Copied" : "Copy"}
                          </button>
                        </div>
                      )}
                      <div>
                        <Link
                          href={`/tapestry/${savedResult.slug}`}
                          className="min-h-10 px-4 rounded-[var(--radius-control)] bg-accent-indigo text-text-inverse text-xs font-semibold inline-flex items-center gap-1.5 no-underline"
                        >
                          Open Shared Heirloom Page
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handlePublish} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary">
                        Tapestry title
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={80}
                          value={saveTitle}
                          onChange={(e) => setSaveTitle(e.target.value)}
                          className="min-h-11 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-sm text-text-primary"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary">
                        Weaver name
                        <input
                          type="text"
                          required
                          maxLength={48}
                          value={saveAuthor}
                          onChange={(e) => setSaveAuthor(e.target.value)}
                          className="min-h-11 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-sm text-text-primary"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary sm:col-span-2">
                        Heirloom story (shown beside your woven cloth)
                        <input
                          type="text"
                          maxLength={400}
                          value={saveStory}
                          onChange={(e) => setSaveStory(e.target.value)}
                          className="min-h-11 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-sm text-text-primary"
                        />
                      </label>
                      <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
                          <input
                            type="checkbox"
                            checked={openToInvite}
                            onChange={(e) => setOpenToInvite(e.target.checked)}
                            className="w-4 h-4 accent-[var(--accent-indigo)]"
                          />
                          Issue a SHA-256 Family Invite Code so relatives can weave their own band below mine
                        </label>
                        <button
                          type="submit"
                          disabled={saveBusy || backendConfigured === false}
                          className="min-h-11 px-5 rounded-[var(--radius-control)] bg-accent-indigo text-text-inverse text-xs font-semibold disabled:opacity-50 cursor-pointer atelier-press"
                        >
                          {saveBusy ? "Saving to PG17…" : "Publish Tapestry"}
                        </button>
                      </div>
                      {backendConfigured === false && (
                        <p className="m-0 sm:col-span-2 text-xs text-text-muted">
                          Database persistence activates when connected to the AWS Amplify Gen 3 preview/production backend. Exports (.WIF / .WAV / .SVG) work immediately offline.
                        </p>
                      )}
                      {saveError && (
                        <p role="alert" className="m-0 sm:col-span-2 text-xs font-medium text-accent-cochineal">
                          {saveError}
                        </p>
                      )}
                    </form>
                  )}
                </div>
              )}
            </section>

            {/* pgvector Harmonic Resonance Strip */}
            <section className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h2 className="m-0 font-mono text-[11px] uppercase tracking-wider text-text-muted">
                  Harmonically Resonant Tapestries · pgvector Cosine Search
                </h2>
                <Link
                  href="/gallery"
                  className="text-xs font-medium text-accent-indigo hover:underline no-underline whitespace-nowrap"
                >
                  Browse archive →
                </Link>
              </div>

              {backendConfigured === true && resonantMatches.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {resonantMatches.map((m) => (
                    <Link
                      key={m.slug}
                      href={`/tapestry/${m.slug}`}
                      className="p-3.5 rounded-[var(--radius-inner)] border border-border-hairline bg-surface-canvas hover:border-border-strong no-underline flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium text-accent-sage tabular-nums">
                          {Math.round(m.similarity * 100)}% harmonic match
                        </span>
                        <span className="font-mono text-[10px] text-text-muted tabular-nums">
                          {m.threadCount} band{m.threadCount === 1 ? "" : "s"}
                        </span>
                      </div>
                      <span className="font-serif text-base font-medium text-text-primary leading-snug">
                        {m.title}
                      </span>
                      <span className="text-xs text-text-muted line-clamp-2">
                        {m.story}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="m-0 text-xs text-text-muted leading-relaxed">
                  {backendConfigured === false
                    ? "Connect this studio to AWS Amplify Gen 3 PostgreSQL 17 to query real HNSW pgvector cosine-similarity matches across the museum archive."
                    : "Adjust your phrase or voice to discover archivally resonant tapestries stored in PostgreSQL."}
                </p>
              )}
            </section>
          </div>
        </div>
      </div>

      <CommandPalette
        open={commandOpen}
        actions={paletteActions}
        onClose={() => setCommandOpen(false)}
      />
    </>
  );
}
