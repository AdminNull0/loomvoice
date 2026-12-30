import { NextRequest, NextResponse } from "next/server";
import {
  backendUnavailableResponse,
  checkRateLimit,
  dataApiRpc,
  getClientIp,
  isBackendConfigured,
  readBoundedJson,
  resolveUserJwt,
  verifySameOriginCsrf,
} from "@/lib/amplify-data";
import { validateAppendThreadInput, validateSlug } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface AppendRpcRow {
  band_index: number;
  new_thread_count: number;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Cross-origin request denied." }, { status: 403 });
  }
  const { slug } = await context.params;
  if (!validateSlug(slug)) {
    return NextResponse.json({ error: "Invalid tapestry slug." }, { status: 400 });
  }
  if (!isBackendConfigured()) return backendUnavailableResponse();

  const ip = getClientIp(req);
  const rl = checkRateLimit(`append:${ip}`, 20);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before weaving another band." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const parsedBody = await readBoundedJson(req);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
  }

  const validated = validateAppendThreadInput(parsedBody.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const jwt = await resolveUserJwt(req);
  const d = validated.data;
  if (!d.inviteCode && !jwt) {
    return NextResponse.json(
      { error: "A family invite code or owner sign-in is required to weave the next band." },
      { status: 403 }
    );
  }

  const rpcRes = await dataApiRpc<AppendRpcRow[]>(
    "append_thread_atomic",
    {
      p_slug: slug.toLowerCase().trim(),
      p_invite_code: d.inviteCode,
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
    if (rpcRes.pgCode === "42501") {
      return NextResponse.json({ error: "Invalid or disabled family invite code." }, { status: 403 });
    }
    if (rpcRes.pgCode === "P0002") {
      return NextResponse.json({ error: "Tapestry not found." }, { status: 404 });
    }
    if (rpcRes.pgCode === "22023") {
      return NextResponse.json({ error: "Band limit reached or invalid acoustic vector." }, { status: 400 });
    }
    return NextResponse.json({ error: rpcRes.error ?? "Could not append woven band." }, { status: rpcRes.status });
  }

  const row = Array.isArray(rpcRes.data) ? rpcRes.data[0] : (rpcRes.data as unknown as AppendRpcRow | undefined);
  return NextResponse.json(
    {
      bandIndex: row?.band_index ?? 1,
      newThreadCount: row?.new_thread_count ?? 2,
    },
    { status: 201 }
  );
}
