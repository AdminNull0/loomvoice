import { NextRequest, NextResponse } from "next/server";
import {
  backendUnavailableResponse,
  dataApiRpc,
  isBackendConfigured,
  readBoundedJson,
} from "@/lib/amplify-data";
import { validateResonantInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface ResonantRow {
  slug: string;
  title: string;
  story: string;
  palette: string;
  shafts: number;
  thread_count: number;
  similarity: number;
}

export async function POST(req: NextRequest) {
  if (!isBackendConfigured()) return backendUnavailableResponse();

  const parsedBody = await readBoundedJson(req);
  if (!parsedBody.ok) {
    return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
  }

  const validated = validateResonantInput(parsedBody.data);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const d = validated.data;
  const rpcRes = await dataApiRpc<ResonantRow[]>("find_resonant_tapestries", {
    p_embedding: d.spectrum16,
    p_exclude_slug: d.excludeSlug,
    p_limit: d.limit,
  });

  if (!rpcRes.ok) {
    return NextResponse.json(
      { error: rpcRes.error ?? "Unable to compute harmonic resonance." },
      { status: rpcRes.status }
    );
  }

  const matches = (rpcRes.data ?? []).map((row) => ({
    slug: row.slug,
    title: row.title,
    story: row.story,
    palette: row.palette,
    shafts: row.shafts,
    threadCount: row.thread_count,
    similarity: Number(Math.max(0, Math.min(1, Number(row.similarity) || 0)).toFixed(4)),
  }));

  return NextResponse.json({ matches }, { status: 200, headers: { "Cache-Control": "no-store" } });
}
