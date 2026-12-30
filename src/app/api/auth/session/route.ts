import { NextRequest, NextResponse } from "next/server";
import { isBackendConfigured, proxyAuthRequest } from "@/lib/amplify-data";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isBackendConfigured()) {
    return NextResponse.json({ authenticated: false, user: null, backendConfigured: false }, { status: 200 });
  }
  const res = await proxyAuthRequest(req, "get-session", "GET");
  if (!res.ok) {
    return NextResponse.json({ authenticated: false, user: null, backendConfigured: true }, { status: 200 });
  }
  const payload = res.data as { user?: { id?: string; email?: string; name?: string } } | null;
  if (!payload?.user?.id) {
    return NextResponse.json({ authenticated: false, user: null, backendConfigured: true }, { status: 200 });
  }
  return NextResponse.json(
    {
      authenticated: true,
      backendConfigured: true,
      user: {
        id: payload.user.id,
        email: payload.user.email ?? "",
        name: payload.user.name ?? "Weaver",
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
