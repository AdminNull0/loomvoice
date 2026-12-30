import { NextRequest, NextResponse } from "next/server";
import {
  backendUnavailableResponse,
  checkRateLimit,
  forwardAuthSetCookies,
  getClientIp,
  isBackendConfigured,
  proxyAuthRequest,
  readBoundedJson,
  verifySameOriginCsrf,
} from "@/lib/amplify-data";
import { validateAuthInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Cross-origin request denied." }, { status: 403 });
  }
  if (!isBackendConfigured()) return backendUnavailableResponse();

  const rl = checkRateLimit(`signup:${getClientIp(req)}`, 8);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sign-up attempts. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const parsed = await readBoundedJson(req);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  const validated = validateAuthInput(parsed.data, true);
  if (!validated.ok) return NextResponse.json({ error: validated.error }, { status: 400 });

  const upstream = await proxyAuthRequest(req, "sign-up/email", "POST", {
    email: validated.data.email,
    password: validated.data.password,
    name: validated.data.name,
  });
  if (!upstream.ok || !upstream.upstream) {
    return NextResponse.json({ error: "Unable to create account. Try another email." }, { status: upstream.status === 422 ? 409 : 400 });
  }

  const payload = upstream.data as { user?: { id?: string; email?: string; name?: string } } | null;
  const response = NextResponse.json(
    {
      authenticated: true,
      user: {
        id: payload?.user?.id ?? "",
        email: payload?.user?.email ?? validated.data.email,
        name: payload?.user?.name ?? validated.data.name ?? "Weaver",
      },
    },
    { status: 201 }
  );
  forwardAuthSetCookies(upstream.upstream, response);
  return response;
}
