# LoomVoice — Voice-to-Weave Acoustic Tapestry & Handloom Draft Studio

<p align="center">
  <img src="./docs/images/banner-brand.png" alt="LoomVoice — Voice-to-Weave Acoustic Tapestry and Handloom Draft Studio on AWS Amplify Gen 3" width="900">
</p>

[![AWS Amplify Gen 3](https://img.shields.io/badge/AWS_Amplify-Gen_3_Basic_($0/mo)-22395d?style=flat-square)](#cost--free-tier-posture)
[![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL_17-pgvector_%2B_RLS-b34b3b?style=flat-square)](#3-architecture--data-flow)
[![Unit Tests](https://img.shields.io/badge/Vitest-15%2F15_Passing-22395d?style=flat-square)](#5-verification-baseline)
[![Strict Audits](https://img.shields.io/badge/Strict_Audits-0%2F0%2F0_Findings-c79634?style=flat-square)](#5-verification-baseline)
[![License](https://img.shields.io/badge/License-Apache--2.0-544a40?style=flat-square)](./LICENSE)

**Humans:** this README documents the craft, real UI captures, weaving math, privacy guarantees, and AWS Amplify Gen 3 architecture behind **LoomVoice** (`#personal-expression`). **AI agents & reviewers:** see [`AGENTS.md`](./AGENTS.md) and [`SECURITY.md`](./SECURITY.md) for strict invariants and module boundaries.

**LoomVoice** transforms any spoken memory or keepsake phrase into a **real, loom-ready 4- or 8-shaft handloom weaving draft**, playable **Web Audio melody**, **`.WIF` v1.1** weaving file, **44.1 kHz `.WAV`**, and archival **SVG tapestry card**—with **zero raw voice recordings ever leaving the browser**.

---

## Fast Links

- **CATEGORY:** `#personal-expression` (*AWS Amplify your Ideas Competition*)
- **LIVE HOSTED APP (Amplify Basic `$0.00/mo`):** `PENDING_AMPLIFY_DEPLOY`
- **PUBLIC DEMO VIDEO (`< 3 min`, `#AWSAmplifyCompetition`):** `PENDING_YOUTUBE_UPLOAD`
- **LICENSE:** [Apache License 2.0](./LICENSE)
- **REVIEWER & SECURITY SPECS:** [`AGENTS.md`](./AGENTS.md) · [`SECURITY.md`](./SECURITY.md)

---

## 1. In 30 Seconds

Voice notes disappear inside folders, and heirloom stories rarely survive as physical objects. **LoomVoice** bridges acoustic memory and traditional textile craft inside a calm **Raw Linen & Natural Dye Atelier** workspace powered by **AWS Amplify Gen 3** (`Basic $0.00/mo`):

1. **15-Second First Weave (Zero Login Wall):** Open the studio, use the preloaded Oaxaca keepsake phrase—or record 4 seconds of real microphone audio—and immediately watch the textile draft re-weave in real time.
2. **Real Handloom Math:** A deterministic 16-bin normalized acoustic profile drives 4- or 8-shaft **Rosepath Overshot**, **Twill**, and **Plain Weave** threading, tie-up, and treadling matrices.
3. **Tactile & Physical Exports:** Strum the woven weft rows aloud through Web Audio synthesis, then download a real **`.WIF` v1.1** draft readable by Fiberworks/WeaveIt/WeavePoint, a **44.1 kHz `.WAV`** audio keepsake, or a crisp **SVG heirloom card**.
4. **Acoustic Resonance & Family Co-Weaving:** Saved tapestries persist to **PostgreSQL 17** on Amplify Gen 3 with **`pgvector` HNSW cosine similarity** (discovering other voices that harmonize with yours) and **SHA-256 invite-gated co-weaving bands** protected by **Row-Level Security (RLS)**.

---

## 2. Interface Walkthrough — Real Captures

All captures below were rendered by headless Playwright against the production Next.js 15 build (`1440×900` desktop and `390×844` mobile, `overflow: false`, zero console errors).

### Raw Linen & Natural Dye Atelier (`1440×900`)

The main studio opens directly on an active woven tapestry canvas alongside natural-dye swatches (*Oaxaca Cochineal*, *Indigo*, *Marigold*), shaft selector (`4` / `8`), live audio strum controls, and instant `.WIF` / `.WAV` / SVG downloads—no login wall blocking the experience.

<p align="center">
  <img src="./docs/images/01-desktop-atelier.png" alt="LoomVoice desktop atelier showing active Oaxaca Cochineal woven tapestry, dye palettes, shaft controls, and instant export actions" width="880">
</p>

### 8-Shaft Handloom Draft Overlay

Toggling the Draft Overlay reveals the complete **threading**, **tie-up**, **treadling**, and **drawdown** grids computed directly from the 16-bin normalized acoustic spectrum—turning voice timbre into a mathematically weaveable pattern.

<p align="center">
  <img src="./docs/images/02-desktop-draft-overlay.png" alt="LoomVoice 8-shaft handloom draft overlay revealing threading, tie-up, treadling, and drawdown matrices" width="880">
</p>

### Community Gallery & Mobile Atelier

The gallery surfaces saved tapestries backed by PostgreSQL 17 (`pgvector` acoustic resonance & `pg_trgm` story search), while mobile (`390×844`) keeps every woven canvas and action touch-accessible with zero horizontal overflow.

<table>
  <tr>
    <td width="64%" valign="top">
      <img src="./docs/images/03-desktop-gallery.png" alt="LoomVoice community gallery layout for exploring resonant woven tapestries" width="100%">
    </td>
    <td width="18%" valign="top">
      <img src="./docs/images/06-mobile-atelier.png" alt="LoomVoice mobile atelier layout verified at 390x844 with zero horizontal overflow" width="100%">
    </td>
    <td width="18%" valign="top">
      <img src="./docs/images/07-mobile-gallery.png" alt="LoomVoice mobile gallery layout verified at 390x844" width="100%">
    </td>
  </tr>
</table>

### In-App Architecture View

A dedicated `/architecture` page communicates the privacy boundary, Amplify Gen 3 schema, and `$0.00/mo` cost posture directly inside the product.

<p align="center">
  <img src="./docs/images/04-desktop-architecture.png" alt="LoomVoice in-app architecture route explaining zero-upload DSP, BFF boundary, and AWS Amplify Gen 3 Basic tier" width="880">
</p>

---

## 3. Architecture & Data Flow

Raw audio **never** leaves the browser. Only the 16-number normalized acoustic spectrum vector, story metadata, and weaving parameters cross the RFC 10017 Next.js 15 BFF into AWS Amplify Gen 3 PostgreSQL 17.

<p align="center">
  <img src="./docs/images/05-architecture-diagram.png" alt="LoomVoice four-layer architecture diagram connecting client Web Audio DSP, deterministic weave/export engine, RFC 10017 Next.js 15 BFF, and AWS Amplify Gen 3 PostgreSQL 17 with pgvector and RLS" width="880">
</p>

| Layer | Module | Responsibility | Never Does |
|---|---|---|---|
| **Client Acoustic DSP** | `src/lib/spectrum.ts`, `src/lib/audio-player.ts` | 4 s Web Audio FFT capture, deterministic text formant synthesizer, 16-bin normalized vector | Upload raw microphone audio or PCM samples |
| **Weave & Export Engine** | `src/lib/weaving.ts`, `src/lib/wif.ts`, `src/lib/audio-wav.ts`, `src/lib/loom-card-svg.ts` | 4/8-shaft draft matrices, `.WIF` v1.1 serialization, 44.1 kHz `.WAV` & SVG heirloom card synthesis | Fabricate dummy drafts or require server round-trips |
| **RFC 10017 BFF API** | `src/app/api/*`, `src/lib/validation.ts` | 9 hardened Next.js 15 App Router routes, strict Zod DTO allowlists, `__Host-` CSRF, fail-closed errors | Expose DB secrets to the browser or fall back to fake rows |
| **AWS Amplify Gen 3** | `migrations/20261226073000_loomvoice_core.sql`, `src/lib/amplify-data.ts` | PostgreSQL 17, `pgvector` HNSW cosine similarity, `pg_trgm`, Row-Level Security, SHA-256 invite codes | Require `pgcrypto` or paid Bedrock/EC2 services |

---

## 4. AWS Agent Toolkit & `aws-amplify` Skill Proof

LoomVoice was built using the official **AWS Agent Toolkit** (`aws/agent-toolkit-for-aws`, pinned commit `554ab0a7d67c5f12181c09873c1cf19afa3b270a`) with the `aws-amplify` skill installed locally under `.agents/skills/aws-amplify/` (full manifest archived in `submissions/aws-amplify-ideas/AGENT_TOOLKIT_PROOF.md`).

Two concrete Amplify Gen 3 findings applied directly from the skill references:
- Switched invite-code UUID generation and hashing in `20261226073000_loomvoice_core.sql` to PostgreSQL 17 built-ins (`pg_catalog.gen_random_uuid()` and `pg_catalog.sha256()`), eliminating any `pgcrypto` extension dependency.
- Configured `amplify.jsonc` with `npx @aws-amplifygen3/adapter-nextjs` and `output_directory: ".amplify"` for native Next.js 15 SSR compatibility.

---

## 5. Verification Baseline

| Gate | Tool / Scope | Result |
|---|---|---|
| **Unit & API Security Tests** | Vitest (`tests/engines.test.ts`, `tests/api-security.test.ts`) | **15 / 15 passing** |
| **TypeScript & Production Build** | `tsc --noEmit` + `next build` | **0 errors · 125 kB First Load JS (`/`)** |
| **Security Static Audit** | `quick_audit.py --strict` | **0 findings** |
| **UI & WCAG 2.2 AA Audit** | `ui_audit.py --strict` | **0 findings** |
| **Brand & SVG Audit** | `brand_svg_audit.py --strict` | **0 findings** |
| **Playwright Responsive QA** | `1440×900` & `390×844` + real `.wif` v1.1 download | **0 errors · `overflow: false`** |

---

## 6. Cost & Free-Tier Posture

| Service | Plan / Tier | Monthly Cost |
|---|---|---:|
| **AWS Amplify Gen 3 Hosting (Next.js 15 SSR)** | Basic Free Tier (100 GB transfer allowance) | **$0.00 / mo** |
| **AWS Amplify PostgreSQL 17 (`pgvector` + `pg_trgm` + RLS)** | Basic Free Tier (1 GB DB included) | **$0.00 / mo** |
| **Audio Analysis & Exports (FFT, `.WIF`, `.WAV`, SVG)** | 100% Client-Side Browser Execution | **$0.00 / mo** |
| **Amazon Bedrock / Paid Add-ons** | Not used (zero paid services wired) | **$0.00 / mo** |
| **Total Operating Cost** | | **`$0.00 / mo`** |

---

**License:** Apache License 2.0 — see [`LICENSE`](./LICENSE). Built by **Null** (`AdminNull0`) for the **AWS Amplify your Ideas Competition** (`#personal-expression`).
