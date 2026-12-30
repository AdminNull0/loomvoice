/**
 * AWS Amplify Gen 3 Data API & Auth BFF Client (RFC 10017 / OWASP ASVS 5.0.0 L2).
 *
 * Uses AMPLIFY_BACKEND_URL + AMPLIFY_BACKEND_PUBLISHABLE_KEY injected automatically
 * by Amplify deployments. Never falls back to fake data — fails closed with 503.
 */

import { NextRequest, NextResponse } from "next/server";

export interface BackendConfig {
  baseUrl: string;
  publishableKey: string;
}

export interface ParsedSetCookie {
  name: string;
  value: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax" | "strict" | "none";
  path: string;
  maxAge?: number;
}

const RATE_BUCKETS = new Map<string, number[]>();
const MAX_JSON_BODY_BYTES = 32 * 1024;
const REQUEST_TIMEOUT_MS = 8000;

export const SESSION_COOKIE_NAMES = [
  "__Host-amplifygen3.session_token",
  "amplifygen3.session_token",
] as const;

export function getBackendConfig(): BackendConfig | null {
  const rawUrl = process.env.AMPLIFY_BACKEND_URL?.trim();
  const rawKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY?.trim();
  if (!rawUrl || !rawKey) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.protocol === "http:" && !["localhost", "127.0.0.1"].includes(parsed.hostname)) {
      return null;
    }
    return {
      baseUrl: parsed.origin,
      publishableKey: rawKey,
    };
  } catch {
    return null;
  }
}

export function isBackendConfigured(): boolean {
  return getBackendConfig() !== null;
}

export function backendUnavailableResponse(): NextResponse {
  return NextResponse.json(
    { error: "Amplify Gen 3 database backend is not connected in this environment." },
    { status: 503 }
  );
}

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return "local-client";
}

export function checkRateLimit(bucketKey: string, limitPerMinute: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowMs = 60_000;
  const existing = RATE_BUCKETS.get(bucketKey) ?? [];
  const active = existing.filter((ts) => now - ts < windowMs);

  // Periodic map bound so memory stays bounded under burst traffic
  if (RATE_BUCKETS.size > 4000) {
    for (const [k, vals] of RATE_BUCKETS.entries()) {
      if (!vals.length || now - vals[vals.length - 1] >= windowMs) {
        RATE_BUCKETS.delete(k);
      }
    }
  }

  if (active.length >= limitPerMinute) {
    RATE_BUCKETS.set(bucketKey, active);
    const oldest = active[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    return { allowed: false, retryAfterSec };
  }

  active.push(now);
  RATE_BUCKETS.set(bucketKey, active);
  return { allowed: true, retryAfterSec: 0 };
}

export function resetRateLimitsForTest(): void {
  RATE_BUCKETS.clear();
}

export function verifySameOriginCsrf(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser server/curl clients without Origin header
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!host) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    return originHost === host.toLowerCase();
  } catch {
    return false;
  }
}

export async function readBoundedJson(
  req: NextRequest
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const ct = req.headers.get("content-type") ?? "";
  if (!ct.toLowerCase().includes("application/json")) {
    return { ok: false, status: 415, error: "Content-Type must be application/json." };
  }
  const lenHeader = req.headers.get("content-length");
  if (lenHeader && Number(lenHeader) > MAX_JSON_BODY_BYTES) {
    return { ok: false, status: 413, error: "Request body exceeds 32 KB limit." };
  }
  try {
    const text = await req.text();
    if (text.length > MAX_JSON_BODY_BYTES) {
      return { ok: false, status: 413, error: "Request body exceeds 32 KB limit." };
    }
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: "Malformed JSON body." };
  }
}

export function parseUpstreamSetCookies(setCookieHeaders: string[]): ParsedSetCookie[] {
  const parsed: ParsedSetCookie[] = [];
  for (const header of setCookieHeaders) {
    const segments = header.split(";").map((s) => s.trim());
    const nameValue = segments.shift();
    if (!nameValue) continue;
    const eqIdx = nameValue.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = nameValue.slice(0, eqIdx).trim();
    const rawVal = nameValue.slice(eqIdx + 1).trim();

    const lowerAttrs = segments.map((attr) => attr.toLowerCase());
    const httpOnly = lowerAttrs.includes("httponly") || name.includes("session_token");
    const secure = lowerAttrs.includes("secure") || name.startsWith("__Host-");
    let sameSite: "lax" | "strict" | "none" = "lax";
    let path = "/";
    let maxAge: number | undefined;

    for (const attr of segments) {
      const lower = attr.toLowerCase();
      if (lower.startsWith("path=")) path = attr.slice(5).trim() || "/";
      else if (lower.startsWith("max-age=")) {
        const n = Number(attr.slice(8).trim());
        if (Number.isFinite(n)) maxAge = Math.floor(n);
      } else if (lower.startsWith("samesite=")) {
        const s = attr.slice(9).trim().toLowerCase();
        if (s === "strict" || s === "lax" || s === "none") sameSite = s;
      }
    }

    // Per official Amplify Gen 3 backend-sdk-server.md: skip empty Max-Age=0 clear cookies
    if (!rawVal && maxAge === 0) continue;

    let value = rawVal;
    try {
      value = decodeURIComponent(rawVal);
    } catch {
      value = rawVal;
    }

    parsed.push({ name, value, httpOnly, secure, sameSite, path, maxAge });
  }
  return parsed;
}

export function forwardAuthSetCookies(upstream: Response, target: NextResponse): void {
  const headersWithGetSetCookie = upstream.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const list =
    typeof headersWithGetSetCookie.getSetCookie === "function"
      ? headersWithGetSetCookie.getSetCookie()
      : [];
  const cookies = parseUpstreamSetCookies(list);
  for (const c of cookies) {
    target.cookies.set(c.name, c.value, {
      httpOnly: c.httpOnly,
      secure: c.secure || c.name.startsWith("__Host-"),
      sameSite: c.sameSite,
      path: c.path,
      ...(c.maxAge !== undefined ? { maxAge: c.maxAge } : {}),
    });
  }
}

export function buildUpstreamSessionCookieHeader(req: NextRequest): string | null {
  const parts: string[] = [];
  for (const name of SESSION_COOKIE_NAMES) {
    const val = req.cookies.get(name)?.value;
    if (val) parts.push(`${name}=${encodeURIComponent(val)}`);
  }
  return parts.length > 0 ? parts.join("; ") : null;
}

export async function resolveUserJwt(req: NextRequest): Promise<string | null> {
  const cfg = getBackendConfig();
  if (!cfg) return null;
  const cookieHeader = buildUpstreamSessionCookieHeader(req);
  if (!cookieHeader) return null;

  try {
    const res = await fetch(`${cfg.baseUrl}/auth/token`, {
      method: "GET",
      headers: {
        apikey: cfg.publishableKey,
        Cookie: cookieHeader,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { token?: unknown };
    return typeof body.token === "string" && body.token.length > 10 ? body.token : null;
  } catch {
    return null;
  }
}

export interface DataApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  pgCode?: string;
  error?: string;
}

export async function dataApiGet<T>(relativePath: string, jwt?: string | null): Promise<DataApiResult<T>> {
  const cfg = getBackendConfig();
  if (!cfg) return { ok: false, status: 503, error: "Backend not configured." };
  const headers: Record<string, string> = {
    apikey: cfg.publishableKey,
    Accept: "application/json",
  };
  if (jwt) headers.Authorization = `Bearer ${jwt}`;

  try {
    const res = await fetch(`${cfg.baseUrl}/rest/${relativePath}`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
      return {
        ok: false,
        status: res.status,
        pgCode: typeof errBody.code === "string" ? errBody.code : undefined,
        error: "Unable to read data from Amplify Postgres.",
      };
    }
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 502, error: "Upstream Amplify database request timed out." };
  }
}

export async function dataApiRpc<T>(
  fnName: string,
  payload: Record<string, unknown>,
  jwt?: string | null
): Promise<DataApiResult<T>> {
  const cfg = getBackendConfig();
  if (!cfg) return { ok: false, status: 503, error: "Backend not configured." };
  const headers: Record<string, string> = {
    apikey: cfg.publishableKey,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (jwt) headers.Authorization = `Bearer ${jwt}`;

  try {
    const res = await fetch(`${cfg.baseUrl}/rest/rpc/${fnName}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
      const pgCode = typeof errBody.code === "string" ? errBody.code : undefined;
      return {
        ok: false,
        status: res.status,
        pgCode,
        error: "Database operation was rejected.",
      };
    }
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 502, error: "Upstream Amplify database request timed out." };
  }
}

export async function proxyAuthRequest(
  req: NextRequest,
  authPath: string,
  method: "GET" | "POST",
  body?: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: unknown; upstream: Response | null }> {
  const cfg = getBackendConfig();
  if (!cfg) return { ok: false, status: 503, data: { error: "Backend not configured." }, upstream: null };

  const headers: Record<string, string> = {
    apikey: cfg.publishableKey,
    Accept: "application/json",
  };
  const cookieHeader = buildUpstreamSessionCookieHeader(req);
  if (cookieHeader) headers.Cookie = cookieHeader;
  const origin = req.headers.get("origin");
  if (origin) headers.Origin = origin;
  if (body) headers["Content-Type"] = "application/json";

  try {
    const upstream = await fetch(`${cfg.baseUrl}/auth/${authPath}`, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const data = await upstream.json().catch(() => ({}));
    return { ok: upstream.ok, status: upstream.status, data, upstream };
  } catch {
    return { ok: false, status: 502, data: { error: "Authentication service unavailable." }, upstream: null };
  }
}
