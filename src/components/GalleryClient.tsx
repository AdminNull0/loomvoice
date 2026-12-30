"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { LoomCanvas } from "./LoomCanvas";
import { DYE_PALETTES, generateWeavingDraft } from "@/lib/weaving";
import { analyzeTextFormants } from "@/lib/spectrum";
import type { TapestrySummary } from "@/lib/shared-types";

function TapestryCard({ item }: { item: TapestrySummary }) {
  const previewDraft = useMemo(() => {
    const profile = analyzeTextFormants(`${item.title} ${item.story}`);
    return generateWeavingDraft(profile, {
      shafts: item.shafts === 8 ? 8 : 4,
      paletteId: item.palette in DYE_PALETTES ? item.palette : "indigo-linen",
      warpEnds: item.shafts === 8 ? 32 : 24,
      weftPicks: 16,
    });
  }, [item.title, item.story, item.shafts, item.palette]);

  const paletteMeta = DYE_PALETTES[item.palette] ?? DYE_PALETTES["indigo-linen"];

  return (
    <Link
      href={`/tapestry/${item.slug}`}
      className="group rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised overflow-hidden hover:border-border-strong no-underline flex flex-col"
    >
      <div className="p-3 bg-surface-canvas border-b border-border-hairline">
        <LoomCanvas
          draft={previewDraft}
          compact
          label={`Preview textile for ${item.title}`}
        />
      </div>
      <div className="p-4 flex flex-col gap-2 flex-1">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-muted tabular-nums">
          <span>{item.shafts}-Shaft · {item.thread_count} band{item.thread_count === 1 ? "" : "s"}</span>
          {item.open_to_invite && (
            <span className="text-accent-sage font-medium">Co-Weave Open</span>
          )}
        </div>
        <h2 className="m-0 font-serif text-lg font-medium text-text-primary leading-snug">
          {item.title}
        </h2>
        <p className="m-0 text-xs text-text-secondary leading-relaxed line-clamp-2 flex-1">
          {item.story || "A woven acoustic keepsake stored in Amplify PostgreSQL 17."}
        </p>
        <div className="pt-2 mt-1 border-t border-border-hairline flex items-center justify-between gap-2 text-xs">
          <span className="text-text-muted truncate">{paletteMeta.name}</span>
          <span className="text-accent-indigo font-semibold inline-flex items-center gap-1 shrink-0">
            Open
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function GalleryClient() {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<TapestrySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      setUnavailable(false);
      const url = query.trim()
        ? `/api/tapestries?q=${encodeURIComponent(query.trim())}&limit=24`
        : "/api/tapestries?limit=24";
      fetch(url, { cache: "no-store" })
        .then(async (res) => {
          if (res.status === 503) {
            if (active) setUnavailable(true);
            return null;
          }
          if (!res.ok) throw new Error("Unable to fetch archive.");
          return (await res.json()) as { tapestries?: TapestrySummary[] };
        })
        .then((data) => {
          if (active && data?.tapestries) {
            setItems(data.tapestries);
          }
        })
        .catch(() => {
          if (active) setError("Could not reach the Amplify PostgreSQL archive.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <label className="relative flex-1 max-w-md">
          <span className="sr-only">Search museum archive by title</span>
          <Search
            className="w-4 h-4 text-text-muted absolute top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ insetInlineStart: "0.875rem" }}
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tapestries (pg_trgm trigram index)…"
            className="w-full min-h-11 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised text-sm text-text-primary placeholder:text-text-muted"
            style={{ paddingInlineStart: "2.5rem", paddingInlineEnd: "0.875rem" }}
          />
        </label>

        <Link
          href="/"
          className="min-h-11 px-4 rounded-[var(--radius-control)] bg-accent-indigo text-text-inverse text-xs font-semibold inline-flex items-center justify-center gap-2 no-underline whitespace-nowrap"
        >
          Weave New Tapestry
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised h-72 animate-pulse"
            />
          ))}
        </div>
      ) : unavailable ? (
        <div className="rounded-[var(--radius-outer)] border border-border-strong bg-surface-raised p-8 text-center">
          <h2 className="m-0 font-serif text-xl font-medium text-text-primary">
            Amplify PostgreSQL 17 is not connected in this local environment.
          </h2>
          <p className="mt-2 mb-5 text-sm text-text-secondary max-w-lg mx-auto leading-relaxed">
            Once deployed to AWS Amplify Gen 3, this museum archive streams real public rows, collaborative family bands, and HNSW pgvector matches directly from PostgreSQL 17 with Row Level Security.
          </p>
          <Link
            href="/"
            className="min-h-11 px-5 rounded-[var(--radius-control)] bg-accent-indigo text-text-inverse text-xs font-semibold inline-flex items-center no-underline"
          >
            Return to Loom Studio
          </Link>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-[var(--radius-outer)] border border-accent-cochineal/40 bg-surface-cochineal-tint p-6 text-sm text-accent-cochineal"
        >
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised p-8 text-center">
          <h2 className="m-0 font-serif text-xl font-medium text-text-primary">
            No matching tapestries found.
          </h2>
          <p className="mt-2 mb-0 text-sm text-text-secondary">
            Try clearing your search filter or weave the first keepsake in this harmonic family.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((item) => (
            <TapestryCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
