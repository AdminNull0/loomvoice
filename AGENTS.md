# AGENTS.md — Reviewer & Agent Guide (`LoomVoice`)

Machine-readable architecture map, invariants, and verification contract for **LoomVoice** (`AWS Amplify your Ideas Competition`, `#personal-expression`).

## Core Invariants
1. **Zero raw audio upload:** Microphone capture (`src/lib/audio-player.ts`) runs strictly inside Web Audio API memory and reduces audio to a 16-bin normalized numeric vector (`SpectrumProfile`). Never send PCM buffers or audio blobs to `/api/*` or the database.
2. **Real weaving math (zero fake previews):** Every grid cell, tie-up, treadling sequence, `.WIF` v1.1 file, 44.1 kHz `.WAV`, and SVG card is generated deterministically from the active `SpectrumProfile` via `src/lib/weaving.ts`, `src/lib/wif.ts`, `src/lib/audio-wav.ts`, and `src/lib/loom-card-svg.ts`.
3. **Fail-closed RFC 10017 BFF:** API routes under `src/app/api/*` validate all inputs via strict Zod DTO allowlists (`src/lib/validation.ts`), enforce CSRF + origin checks on mutations, and return honest errors when the Amplify PostgreSQL backend is unconfigured—never fabricated mock matches or fake DB saves.
4. **PostgreSQL 17 native primitives only:** `migrations/20261226073000_loomvoice_core.sql` relies strictly on `vector`, `pg_trgm`, and built-in `pg_catalog.gen_random_uuid()` / `pg_catalog.sha256()` (no `pgcrypto`).
5. **AWS Amplify Basic (`$0.00/mo`) boundary:** No Bedrock, EC2, RDS, Lambda, or paid WAF add-ons. `amplify.jsonc` targets `npx @aws-amplifygen3/adapter-nextjs` with `output_directory: ".amplify"`.

## Key File Map
- `src/lib/spectrum.ts` — 16-bin acoustic normalization & deterministic text formant analyzer
- `src/lib/weaving.ts` — 4/8-shaft handloom draft generator (`Rosepath Overshot`, `Twill`, `Plain`)
- `src/lib/wif.ts` — standard `.WIF` v1.1 serializer for physical loom software
- `src/lib/audio-wav.ts` — 44.1 kHz mono `.WAV` synthesizer from woven weft rows
- `src/lib/loom-card-svg.ts` — archival SVG tapestry card exporter
- `src/lib/validation.ts` — strict Zod schemas & security validators
- `src/lib/amplify-data.ts` — PostgreSQL 17 / Amplify Data API client wrapper (fail-closed)
- `src/components/LoomStudio.tsx` — interactive atelier canvas, live recording, exports, `⌘K` palette
- `migrations/` — PostgreSQL 17 core schema (RLS + `pgvector` HNSW + `pg_trgm`) & museum seed
- `tests/` — Vitest suites (`engines.test.ts`, `api-security.test.ts`)

## Verification Commands
- `npm test` — `15 / 15` Vitest unit & API security tests
- `npx tsc --noEmit && npm run build` — clean TypeScript + Next.js 15 production build
- Strict audits (`0` findings): `quick_audit.py --strict`, `ui_audit.py --strict`, `brand_svg_audit.py --strict`
