"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, FileCode2, Grid2x2, Plus, Volume2 } from "lucide-react";
import { LoomCanvas, type LoomBandItem } from "./LoomCanvas";
import { analyzeTextFormants } from "@/lib/spectrum";
import {
  ALL_WEAVE_STRUCTURES,
  DYE_PALETTES,
  generateWeavingDraft,
  type WeaveStructure,
} from "@/lib/weaving";
import { serializeWif } from "@/lib/wif";
import { renderTapestryWav } from "@/lib/audio-wav";
import { renderLoomCardSvg } from "@/lib/loom-card-svg";
import { strumMelodySequence, triggerFileDownload } from "@/lib/audio-player";
import {
  profileFromThread,
  slugifyFilename,
  type ResonantMatch,
  type TapestrySummary,
  type TapestryThreadRecord,
} from "@/lib/shared-types";

export function TapestryHeirloomClient({ slug }: { slug: string }) {
  const [tapestry, setTapestry] = useState<TapestrySummary | null>(null);
  const [threads, setThreads] = useState<TapestryThreadRecord[]>([]);
  const [resonant, setResonant] = useState<ResonantMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeWeftRow, setActiveWeftRow] = useState(-1);
  const stopStrumRef = useRef<(() => void) | null>(null);

  // Co-weave next band form state
  const [inviteCode, setInviteCode] = useState("");
  const [contributorName, setContributorName] = useState("");
  const [newPhrase, setNewPhrase] = useState("");
  const [newStructure, setNewStructure] = useState<WeaveStructure>("2/2 Twill");
  const [appendBusy, setAppendBusy] = useState(false);
  const [appendError, setAppendError] = useState("");
  const [appendOk, setAppendOk] = useState("");

  const loadTapestry = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/tapestries/${encodeURIComponent(slug)}`, { cache: "no-store" });
      if (res.status === 404) {
        setError("This heirloom tapestry could not be found.");
        return;
      }
      if (res.status === 503) {
        setError("AWS Amplify PostgreSQL 17 is not connected in this local environment.");
        return;
      }
      if (!res.ok) throw new Error("Load error");
      const data = (await res.json()) as {
        tapestry: TapestrySummary;
        threads: TapestryThreadRecord[];
      };
      setTapestry(data.tapestry);
      setThreads(data.threads ?? []);

      if (data.threads?.[0]?.spectrum_16?.length === 16) {
        fetch("/api/resonant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            spectrum16: data.threads[0].spectrum_16,
            excludeSlug: data.tapestry.slug,
            limit: 3,
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.matches) setResonant(d.matches);
          })
          .catch(() => {});
      }
    } catch {
      setError("Could not reach the Amplify Data API.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadTapestry();
    return () => stopStrumRef.current?.();
  }, [loadTapestry]);

  const loomBands: LoomBandItem[] = useMemo(() => {
    if (!tapestry) return [];
    return threads.map((th) => {
      const profile = profileFromThread(th);
      const draft = generateWeavingDraft(profile, {
        shafts: tapestry.shafts === 8 ? 8 : 4,
        paletteId: tapestry.palette in DYE_PALETTES ? tapestry.palette : "indigo-linen",
        structure: th.weave_structure,
        warpEnds: Math.max(24, Math.min(64, th.warp_density || 48)),
        weftPicks: 20,
      });
      return {
        id: th.id,
        label: th.contributor_name,
        draft,
        melodyHz: profile.melodyHz,
        bands: profile.bands,
      };
    });
  }, [tapestry, threads]);

  const handlePlayChorus = () => {
    if (loomBands.length === 0) return;
    stopStrumRef.current?.();
    const combinedMelody = loomBands.flatMap((b) => b.melodyHz.slice(0, 4));
    const combinedBands = loomBands.flatMap((b) => b.bands.slice(0, 4));
    stopStrumRef.current = strumMelodySequence(combinedMelody, combinedBands, (step) =>
      setActiveWeftRow(step)
    );
  };

  const handleExportPrimary = (kind: "wif" | "wav" | "svg") => {
    if (!tapestry || loomBands.length === 0) return;
    const primary = loomBands[0];
    const base = slugifyFilename(tapestry.title);
    if (kind === "wif") {
      triggerFileDownload(`${base}.wif`, serializeWif(primary.draft, tapestry.title), "text/plain;charset=utf-8");
    } else if (kind === "wav") {
      const combinedMelody = loomBands.flatMap((b) => b.melodyHz.slice(0, 6));
      const wav = renderTapestryWav(combinedMelody, primary.bands);
      triggerFileDownload(`${base}.wav`, wav.bytes as unknown as BlobPart, "audio/wav");
    } else {
      const svg = renderLoomCardSvg(primary.draft, {
        title: tapestry.title,
        phrase: threads[0]?.phrase_excerpt ?? "",
        dominantHz: threads[0]?.dominant_hz ?? 293.7,
      });
      triggerFileDownload(`${base}-loom-card.svg`, svg, "image/svg+xml;charset=utf-8");
    }
  };

  const handleAppendBand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tapestry) return;
    setAppendBusy(true);
    setAppendError("");
    setAppendOk("");
    try {
      const profile = analyzeTextFormants(newPhrase);
      const draft = generateWeavingDraft(profile, {
        shafts: tapestry.shafts === 8 ? 8 : 4,
        paletteId: tapestry.palette,
        structure: newStructure,
        warpEnds: threads[0]?.warp_density ?? 48,
        weftPicks: 20,
      });
      const res = await fetch(`/api/tapestries/${encodeURIComponent(tapestry.slug)}/threads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteCode: inviteCode.trim() || undefined,
          contributorName: contributorName.trim(),
          sourceMode: "text",
          phraseExcerpt: newPhrase.trim().slice(0, 160),
          weaveStructure: draft.structure,
          warpDensity: draft.warpEnds,
          dominantHz: profile.dominantHz,
          spectrum16: profile.bands,
          draftMeta: {
            timbreLabel: profile.timbreLabel,
            entropy: profile.entropy,
            centroid: profile.centroid,
            maxWarpFloat: draft.metrics.maxWarpFloat,
            maxWeftFloat: draft.metrics.maxWeftFloat,
            interlacingDensity: draft.metrics.interlacingDensity,
          },
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        bandIndex?: number;
        error?: string;
      };
      if (!res.ok) {
        setAppendError(body.error ?? "Unable to append your woven band.");
        return;
      }
      setAppendOk(`Band #${(body.bandIndex ?? threads.length) + 1} woven atomically into PostgreSQL 17.`);
      setNewPhrase("");
      await loadTapestry();
    } catch {
      setAppendError("Network error while weaving the next band.");
    } finally {
      setAppendBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-12" aria-busy="true">
        <div className="h-96 rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised animate-pulse" />
      </div>
    );
  }

  if (error || !tapestry) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="m-0 font-serif text-3xl font-medium text-text-primary">
          {error || "Tapestry not found"}
        </h1>
        <p className="mt-3 mb-6 text-sm text-text-secondary">
          Return to the studio to weave a new voice keepsake or explore the museum archive.
        </p>
        <Link
          href="/gallery"
          className="min-h-11 px-5 rounded-[var(--radius-control)] bg-accent-indigo text-text-inverse text-xs font-semibold inline-flex items-center gap-2 no-underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Archive
        </Link>
      </div>
    );
  }

  const paletteMeta = DYE_PALETTES[tapestry.palette] ?? DYE_PALETTES["indigo-linen"];

  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline pb-5">
        <div>
          <Link
            href="/gallery"
            className="text-xs font-medium text-text-muted hover:text-text-primary no-underline inline-flex items-center gap-1 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Museum Archive
          </Link>
          <h1 className="m-0 font-serif text-3xl sm:text-4xl font-medium tracking-tight text-text-primary leading-tight">
            {tapestry.title}
          </h1>
          <p className="mt-1.5 mb-0 text-sm text-text-secondary max-w-2xl">
            {tapestry.story}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePlayChorus}
            className="min-h-10 px-4 rounded-[var(--radius-control)] bg-accent-indigo text-text-inverse text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer atelier-press"
          >
            <Volume2 className="w-4 h-4" aria-hidden="true" />
            Play Family Chorus
          </button>
          <button
            type="button"
            onClick={() => handleExportPrimary("wif")}
            className="min-h-10 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised text-xs font-semibold text-text-primary inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
            .WIF
          </button>
          <button
            type="button"
            onClick={() => handleExportPrimary("wav")}
            className="min-h-10 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised text-xs font-semibold text-text-primary inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            .WAV
          </button>
          <button
            type="button"
            onClick={() => handleExportPrimary("svg")}
            className="min-h-10 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised text-xs font-semibold text-text-primary inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
            .SVG
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        <div className="flex flex-col gap-5 min-w-0">
          <section className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs font-mono text-text-muted tabular-nums">
              <span>{tapestry.shafts}-Shaft · {paletteMeta.name}</span>
              <span>{threads.length} woven band{threads.length === 1 ? "" : "s"}</span>
            </div>
            <LoomCanvas
              bands={loomBands}
              activeWeftHighlight={activeWeftRow}
              label={`Collaborative heirloom tapestry ${tapestry.title}`}
            />
          </section>

          <section className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised p-5">
            <h2 className="m-0 mb-3 font-mono text-[11px] uppercase tracking-wider text-text-muted">
              Ordered Woven Bands
            </h2>
            <ol className="m-0 p-0 list-none divide-y divide-border-hairline">
              {threads.map((th) => (
                <li key={th.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="min-w-0">
                    <p className="m-0 text-sm font-semibold text-text-primary">
                      Band {th.band_index + 1} · {th.contributor_name}
                    </p>
                    {th.phrase_excerpt && (
                      <p className="mt-0.5 mb-0 text-xs text-text-secondary italic truncate">
                        “{th.phrase_excerpt}”
                      </p>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-text-muted tabular-nums shrink-0">
                    {th.weave_structure} · {Number(th.dominant_hz).toFixed(1)} Hz
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="flex flex-col gap-5">
          {tapestry.open_to_invite && (
            <section className="rounded-[var(--radius-outer)] border border-border-strong bg-surface-raised p-5">
              <h2 className="m-0 font-serif text-xl font-medium text-text-primary flex items-center gap-2">
                <Plus className="w-4 h-4 text-accent-cochineal" aria-hidden="true" />
                Weave Next Band
              </h2>
              <p className="mt-1 mb-4 text-xs text-text-secondary leading-relaxed">
                Enter your family invite code to append a new woven band atomically in PostgreSQL and recompute the tapestry&apos;s <span className="font-mono">pgvector</span> centroid.
              </p>

              <form onSubmit={handleAppendBand} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary">
                  Family invite code
                  <input
                    type="text"
                    required
                    maxLength={32}
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="10-character code"
                    className="min-h-10 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas font-mono text-sm text-text-primary"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary">
                  Your name
                  <input
                    type="text"
                    required
                    maxLength={48}
                    value={contributorName}
                    onChange={(e) => setContributorName(e.target.value)}
                    placeholder="e.g. Mateo"
                    className="min-h-10 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-sm text-text-primary"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary">
                  Your phrase or memory
                  <textarea
                    required
                    rows={2}
                    maxLength={160}
                    value={newPhrase}
                    onChange={(e) => setNewPhrase(e.target.value)}
                    placeholder="Add your voice line…"
                    className="px-3 py-2 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-sm text-text-primary resize-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-text-secondary">
                  Weave structure
                  <select
                    value={newStructure}
                    onChange={(e) => setNewStructure(e.target.value as WeaveStructure)}
                    className="min-h-10 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-sm text-text-primary"
                  >
                    {ALL_WEAVE_STRUCTURES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>

                {appendError && (
                  <p role="alert" className="m-0 text-xs font-medium text-accent-cochineal">
                    {appendError}
                  </p>
                )}
                {appendOk && (
                  <p role="status" className="m-0 text-xs font-medium text-accent-sage">
                    {appendOk}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={appendBusy}
                  className="min-h-11 rounded-[var(--radius-control)] bg-accent-cochineal text-text-inverse text-xs font-semibold disabled:opacity-50 cursor-pointer atelier-press"
                >
                  {appendBusy ? "Weaving band…" : "Append Band to Loom"}
                </button>
              </form>
            </section>
          )}

          <section className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised p-5">
            <h2 className="m-0 mb-3 font-mono text-[11px] uppercase tracking-wider text-text-muted">
              Harmonically Resonant (pgvector)
            </h2>
            {resonant.length === 0 ? (
              <p className="m-0 text-xs text-text-muted">
                No additional public tapestries match this band yet.
              </p>
            ) : (
              <ul className="m-0 p-0 list-none flex flex-col gap-2.5">
                {resonant.map((m) => (
                  <li key={m.slug}>
                    <Link
                      href={`/tapestry/${m.slug}`}
                      className="block p-3 rounded-[var(--radius-inner)] border border-border-hairline bg-surface-canvas hover:border-border-strong no-underline"
                    >
                      <div className="flex justify-between text-[11px] font-mono tabular-nums mb-1">
                        <span className="text-accent-sage font-medium">
                          {Math.round(m.similarity * 100)}% match
                        </span>
                        <span className="text-text-muted">{m.shafts}-shaft</span>
                      </div>
                      <span className="font-serif text-base font-medium text-text-primary">
                        {m.title}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
