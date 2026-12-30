import Link from "next/link";
import { ArrowRight, Database, Lock, Radio, ShieldCheck } from "lucide-react";

const ARCH_LAYERS = [
  {
    icon: Radio,
    title: "1. Local Acoustic & Formant DSP",
    detail:
      "Microphone capture (Web Audio AnalyserNode) and deterministic vowel-formant phrase synthesis stay 100% inside the browser. Raw voice recordings never touch the server — only a normalized 16-band harmonic vector leaves the device.",
  },
  {
    icon: Database,
    title: "2. Amplify Gen 3 Managed PostgreSQL 17",
    detail:
      "Stores tapestries, ordered multi-contributor bands, and 16-D harmonic_embedding vectors indexed with HNSW (vector_cosine_ops) plus pg_trgm title search. Zero external AI APIs, zero third-party SaaS databases.",
  },
  {
    icon: Lock,
    title: "3. Least-Privilege RLS & Atomic RPCs",
    detail:
      "All public reads go through security_invoker view public.public_tapestries (invite_code_hash is never exposed). Mutations execute inside SECURITY DEFINER functions with SET search_path = '' and row-locked atomic band numbering.",
  },
  {
    icon: ShieldCheck,
    title: "4. RFC 10017 Same-Origin BFF",
    detail:
      "Next.js 15 route handlers validate every DTO against strict allowlists, enforce origin CSRF checks, rate-limit writes, and forward __Host- HttpOnly Amplify Auth session cookies without ever touching localStorage.",
  },
];

const COST_ROWS = [
  { resource: "AWS Amplify Gen 3 Hosting (Next.js 15 SSR)", plan: "Basic Free Tier", cost: "$0.00 / mo" },
  { resource: "Managed PostgreSQL 17 + pgvector + pg_trgm", plan: "Included (1 GB DB)", cost: "$0.00 / mo" },
  { resource: "Amplify Auth (Email + Password + BFF cookies)", plan: "Included", cost: "$0.00 / mo" },
  { resource: "External LLMs / S3 / Bedrock / Lambda", plan: "Not required", cost: "$0.00 / mo" },
];

export default function ArchitecturePage() {
  return (
    <div className="atelier-linen-ground">
      <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-8">
        <div className="border-b border-border-hairline pb-5">
          <p className="m-0 mb-2 font-mono text-[11px] uppercase tracking-widest text-accent-cochineal">
            System Design &amp; Economics
          </p>
          <h1 className="m-0 font-serif text-3xl sm:text-4xl font-medium tracking-tight text-text-primary">
            How LoomVoice runs at $0.00/mo on AWS Amplify Gen 3
          </h1>
          <p className="mt-2 mb-0 text-sm text-text-secondary max-w-2xl leading-relaxed">
            Built using the official AWS Agent Toolkit <span className="font-mono text-xs">aws-amplify</span> skill, real 4/8-shaft textile mathematics (<span className="font-mono text-xs">drawdown[r][c] = tieUp[threading[c] - 1][treadling[r] - 1]</span>), and strict OWASP ASVS 5.0.0 L2 security boundaries.
          </p>
        </div>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {ARCH_LAYERS.map(({ icon: Icon, title, detail }) => (
            <article
              key={title}
              className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised p-5"
            >
              <div className="w-9 h-9 rounded-[var(--radius-control)] bg-surface-indigo-tint text-accent-indigo flex items-center justify-center mb-3">
                <Icon className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 className="m-0 font-serif text-lg font-medium text-text-primary">
                {title}
              </h2>
              <p className="mt-2 mb-0 text-sm text-text-secondary leading-relaxed">
                {detail}
              </p>
            </article>
          ))}
        </section>

        <section className="rounded-[var(--radius-outer)] border border-border-hairline bg-surface-raised overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border-hairline">
            <h2 className="m-0 font-mono text-[11px] uppercase tracking-wider text-text-muted">
              Verified Monthly Operating Cost Breakdown
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border-hairline bg-surface-canvas text-start text-xs font-mono uppercase tracking-wider text-text-muted">
                  <th className="py-3 px-5 text-start font-medium">Component</th>
                  <th className="py-3 px-5 text-start font-medium">Tier</th>
                  <th className="py-3 px-5 text-end font-medium">Monthly Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {COST_ROWS.map((r) => (
                  <tr key={r.resource}>
                    <td className="py-3 px-5 text-text-primary">{r.resource}</td>
                    <td className="py-3 px-5 text-text-secondary">{r.plan}</td>
                    <td className="py-3 px-5 text-end font-mono tabular-nums text-accent-sage font-medium">
                      {r.cost}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border-strong bg-surface-canvas font-semibold">
                  <td className="py-3.5 px-5 text-text-primary" colSpan={2}>
                    Total estimated running cost (inside Amplify Basic allowances)
                  </td>
                  <td className="py-3.5 px-5 text-end font-mono tabular-nums text-accent-sage">
                    $0.00 / mo
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/"
            className="min-h-11 px-5 rounded-[var(--radius-control)] bg-accent-indigo text-text-inverse text-xs font-semibold inline-flex items-center gap-2 no-underline"
          >
            Open Loom Studio
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link
            href="/gallery"
            className="min-h-11 px-5 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised text-xs font-semibold text-text-primary inline-flex items-center no-underline"
          >
            Explore Museum Archive
          </Link>
        </div>
      </div>
    </div>
  );
}
