# Security & Privacy Posture — `LoomVoice`

- **Audio Minimization:** Raw voice recordings are processed exclusively in browser RAM via the Web Audio API (`AnalyserNode` FFT) and discarded immediately upon stopping capture. Only a 16-element normalized spectrum vector (`0..1`) leaves the device when a user explicitly saves a tapestry.
- **RFC 10017 BFF Isolation:** Database credentials and server-side Amplify Data tokens remain strictly inside Next.js 15 server route handlers (`src/app/api/*`). No auth or DB tokens are stored in `localStorage`, `sessionStorage`, or `IndexedDB`.
- **Input & Output Hygiene:** Every mutating API route validates payloads against strict Zod allowlists (`src/lib/validation.ts`), strips unexpected properties, and enforces same-origin / CSRF protections. SVG card generation escapes all user text safely without `dangerouslySetInnerHTML` on untrusted strings.
- **Row-Level Security (RLS):** `migrations/20261226073000_loomvoice_core.sql` enables PostgreSQL 17 RLS policies isolating public read access, owner mutations, and invite-gated co-weaving bands verified via `pg_catalog.sha256()` digests (never storing raw invite secrets in plaintext).
- **Fail-Closed Behavior:** When backend credentials are missing or unreachable, `/api/health` and mutating routes report explicit status codes and never fabricate saved rows or fake `pgvector` matches.
- **Free-Tier Cost Safety:** Deployed exclusively on AWS Amplify Gen 3 Basic (`$0.00/mo`) with zero Bedrock invocations or pay-as-you-go add-ons.
