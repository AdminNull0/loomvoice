import { NextRequest, NextResponse } from "next/server";
import {
  isBackendConfigured,
  proxyAuthRequest,
  SESSION_COOKIE_NAMES,
  verifySameOriginCsrf,
} from "@/lib/amplify-data";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Cross-origin request denied." }, { status: 403 });
  }
  if (isBackendConfigured()) {
    await proxyAuthRequest(req, "sign-out", "POST", {});
  }
  const response = NextResponse.json({ authenticated: false, user: null }, { status: 200 });
  for (const name of SESSION_COOKIE_NAMES) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure: name.startsWith("__Host-"),
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
  return response;
}
