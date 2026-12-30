import { NextRequest, NextResponse } from "next/server";
import {
  backendUnavailableResponse,
  checkRateLimit,
  dataApiGet,
  dataApiRpc,
  getClientIp,
  isBackendConfigured,
  readBoundedJson,
  resolveUserJwt,
  verifySameOriginCsrf,
} from "@/lib/amplify-data";
import { sanitizeSearchQuery, validateCreateTapestryInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface TapestrySummaryRow {
  id: string;
  slug: string;
  title: string;
  story: string;
  shafts: number;
  palette: string;
  visibility: string;
  open_to_invite: boolean;
  thread_count: number;
  created_at: string;
  updated_at: string;
}

interface CreateRpcRow {
  tapestry_id: string;
  slug: string;
  invite_code: string | null;
}

export async function GET(req: NextRequest) {
  if (!isBackendConfigured()) return backendUnavailableResponse();

  const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? "18");
  const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(24, Math.floor(limitParam))) : 18;
  const search = sanitizeSearchQuery(req.nextUrl.searchParams.get("q"));

  const params = new URLSearchParams({
    select: "id,slug,title,story,shafts,palette,visibility,open_to_invite,thread_count,created_at,updated_at",
    order: "created_at.desc",
    limit: String(limit),
  });
  if (search) {
    params.set("title", `ilike.*${search}*`);
  }

  const res = await dataApiGet<TapestrySummaryRow[]>(`public_tapestries?${params.toString()}`);
  if (!res.ok) {
    return NextResponse.json({ error: res.error ?? "Failed to load archive." }, { status: res.status });
  }

  const tapestries = res.data ?? [];
  return NextResponse.json(
    { tapestries, total: tapestries.length },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Cross-origin request denied." }, { status: 403 });
  }
  if (!isBackendConfigured()) return backendUnavailableResponse();

  const ip = getClientIp(req);
  const rl = checkRateLimit(`create:${ip}`, 15);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before weaving another tapestry." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const parsedBody = await readBoundedJson(req);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
  }

  const validated = validateCreateTapestryInput(parsedBody.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const d = validated.data;
  const jwt = await resolveUserJwt(req);

  const rpcRes = await dataApiRpc<CreateRpcRow[]>(
    "create_tapestry_with_first_thread",
    {
      p_slug: d.slug,
      p_title: d.title,
      p_story: d.story,
      p_shafts: d.shafts,
      p_palette: d.palette,
      p_visibility: d.visibility,
      p_open_to_invite: d.openToInvite,
      p_contributor_name: d.contributorName,
      p_source_mode: d.sourceMode,
      p_phrase_excerpt: d.phraseExcerpt,
      p_weave_structure: d.weaveStructure,
      p_warp_density: d.warpDensity,
      p_dominant_hz: d.dominantHz,
      p_spectrum_16: d.spectrum16,
      p_draft_meta: d.draftMeta,
    },
    jwt
  );

  if (!rpcRes.ok) {
    const status = rpcRes.pgCode === "42501" ? 401 : rpcRes.pgCode === "22023" ? 400 : rpcRes.pgCode === "23505" ? 409 : rpcRes.status;
    return NextResponse.json(
      {
        error:
          status === 401
            ? "Sign in is required to create a private tapestry."
            : status === 409
              ? "A tapestry with this URL slug already exists."
              : rpcRes.error ?? "Unable to save tapestry.",
      },
      { status }
    );
  }

  const row = Array.isArray(rpcRes.data) ? rpcRes.data[0] : (rpcRes.data as unknown as CreateRpcRow | undefined);
  if (!row || !row.slug) {
    return NextResponse.json({ error: "Unexpected response from database." }, { status: 502 });
  }

  return NextResponse.json(
    {
      tapestryId: row.tapestry_id,
      slug: row.slug,
      inviteCode: row.invite_code ?? null,
    },
    { status: 201 }
  );
}
