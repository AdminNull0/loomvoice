import { NextRequest, NextResponse } from "next/server";
import {
  backendUnavailableResponse,
  dataApiGet,
  isBackendConfigured,
  resolveUserJwt,
} from "@/lib/amplify-data";
import { validateSlug } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface TapestryRow {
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

interface ThreadRow {
  id: string;
  tapestry_id: string;
  band_index: number;
  contributor_name: string;
  source_mode: string;
  phrase_excerpt: string;
  weave_structure: string;
  warp_density: number;
  dominant_hz: number;
  spectrum_16: number[];
  draft_meta: Record<string, unknown>;
  created_at: string;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  if (!validateSlug(slug)) {
    return NextResponse.json({ error: "Invalid tapestry slug." }, { status: 400 });
  }
  if (!isBackendConfigured()) return backendUnavailableResponse();

  const normalizedSlug = slug.toLowerCase().trim();
  const jwt = await resolveUserJwt(req);

  const tParams = new URLSearchParams({
    slug: `eq.${normalizedSlug}`,
    select: "id,slug,title,story,shafts,palette,visibility,open_to_invite,thread_count,created_at,updated_at",
    limit: "1",
  });

  const tRes = await dataApiGet<TapestryRow[]>(`tapestries?${tParams.toString()}`, jwt);
  if (!tRes.ok) {
    return NextResponse.json({ error: tRes.error ?? "Unable to load tapestry." }, { status: tRes.status });
  }

  const tapestry = tRes.data?.[0];
  if (!tapestry) {
    return NextResponse.json({ error: "Tapestry not found." }, { status: 404 });
  }

  const thParams = new URLSearchParams({
    tapestry_id: `eq.${tapestry.id}`,
    select:
      "id,tapestry_id,band_index,contributor_name,source_mode,phrase_excerpt,weave_structure,warp_density,dominant_hz,spectrum_16,draft_meta,created_at",
    order: "band_index.asc",
    limit: "64",
  });

  const thRes = await dataApiGet<ThreadRow[]>(`tapestry_threads?${thParams.toString()}`, jwt);
  if (!thRes.ok) {
    return NextResponse.json({ error: thRes.error ?? "Unable to load woven bands." }, { status: thRes.status });
  }

  return NextResponse.json(
    { tapestry, threads: thRes.data ?? [] },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
