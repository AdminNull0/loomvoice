import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import {
  sanitizeSearchQuery,
  validateAppendThreadInput,
  validateAuthInput,
  validateCreateTapestryInput,
  validateResonantInput,
  validateSlug,
} from "../src/lib/validation";
import {
  checkRateLimit,
  parseUpstreamSetCookies,
  resetRateLimitsForTest,
} from "../src/lib/amplify-data";
import { GET as getTapestries, POST as postTapestry } from "../src/app/api/tapestries/route";
import { POST as postResonant } from "../src/app/api/resonant/route";
import { GET as getHealth } from "../src/app/api/health/route";

const VALID_SPECTRUM = [
  0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8,
  0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2,
];

describe("BOPLA input validation", () => {
  it("accepts a valid create tapestry DTO and strips unexpected fields", () => {
    const res = validateCreateTapestryInput({
      title: "Family Rain Loom",
      story: "Sunday morning in Oaxaca",
      shafts: 8,
      palette: "oaxaca-cochineal",
      openToInvite: true,
      contributorName: "Elena",
      sourceMode: "text",
      phraseExcerpt: "Warm rain on clay tiles",
      weaveStructure: "Rosepath Overshot",
      warpDensity: 48,
      dominantHz: 440.5,
      spectrum16: VALID_SPECTRUM,
      owner_id: "injected-admin-id",
      invite_code_hash: "injected-hash",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.slug).toMatch(/^[a-z0-9][a-z0-9-]{2,79}$/);
      expect("owner_id" in res.data).toBe(false);
      expect("invite_code_hash" in res.data).toBe(false);
    }
  });

  it("rejects invalid shafts, palettes, out-of-range Hz, and non-16 spectra", () => {
    expect(
      validateCreateTapestryInput({
        title: "Bad Shaft",
        shafts: 16,
        palette: "indigo-linen",
        sourceMode: "text",
        weaveStructure: "Plain Tabby",
        warpDensity: 32,
        dominantHz: 220,
        spectrum16: VALID_SPECTRUM,
      }).ok
    ).toBe(false);

    expect(
      validateCreateTapestryInput({
        title: "Bad Palette",
        shafts: 4,
        palette: "neon-cyber",
        sourceMode: "text",
        weaveStructure: "Plain Tabby",
        warpDensity: 32,
        dominantHz: 220,
        spectrum16: VALID_SPECTRUM,
      }).ok
    ).toBe(false);

    expect(
      validateCreateTapestryInput({
        title: "Bad Hz",
        shafts: 4,
        palette: "indigo-linen",
        sourceMode: "text",
        weaveStructure: "Plain Tabby",
        warpDensity: 32,
        dominantHz: 9999,
        spectrum16: VALID_SPECTRUM,
      }).ok
    ).toBe(false);

    expect(validateResonantInput({ spectrum16: [0.1, 0.2] }).ok).toBe(false);
    expect(validateResonantInput({ spectrum16: VALID_SPECTRUM, limit: 50 }).ok).toBe(false);
  });

  it("rejects malformed slugs and PostgREST injection characters", () => {
    expect(validateSlug("oaxaca-rain")).toBe(true);
    expect(validateSlug("../etc/passwd")).toBe(false);
    expect(validateSlug("a;drop table tapestries")).toBe(false);
    expect(sanitizeSearchQuery("rain.*,or.(id.eq.1)")).toBe("rain or id eq 1");
  });

  it("validates append thread and auth inputs strictly", () => {
    expect(
      validateAppendThreadInput({
        inviteCode: "abc1234567",
        contributorName: "Mateo",
        sourceMode: "text",
        phraseExcerpt: "Hello world",
        weaveStructure: "2/2 Twill",
        warpDensity: 48,
        dominantHz: 330,
        spectrum16: VALID_SPECTRUM,
      }).ok
    ).toBe(true);

    expect(validateAuthInput({ email: "bad-email", password: "short" }).ok).toBe(false);
    expect(validateAuthInput({ email: "weaver@example.com", password: "long-valid-password-1" }, true).ok).toBe(false);
    expect(
      validateAuthInput(
        { email: "weaver@example.com", password: "long-valid-password-1", name: "Elena" },
        true
      ).ok
    ).toBe(true);
  });
});

describe("Amplify Gen 3 BFF security controls", () => {
  const prevUrl = process.env.AMPLIFY_BACKEND_URL;
  const prevKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;

  beforeEach(() => {
    delete process.env.AMPLIFY_BACKEND_URL;
    delete process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
    resetRateLimitsForTest();
  });

  afterEach(() => {
    if (prevUrl) process.env.AMPLIFY_BACKEND_URL = prevUrl;
    if (prevKey) process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = prevKey;
  });

  it("fails closed with 503 when Amplify backend env vars are unset", async () => {
    const healthRes = await getHealth();
    const healthJson = await healthRes.json();
    expect(healthRes.status).toBe(200);
    expect(healthJson.backendConfigured).toBe(false);

    const listReq = new NextRequest("http://localhost:3000/api/tapestries");
    expect((await getTapestries(listReq)).status).toBe(503);

    const resReq = new NextRequest("http://localhost:3000/api/resonant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spectrum16: VALID_SPECTRUM }),
    });
    expect((await postResonant(resReq)).status).toBe(503);
  });

  it("blocks cross-origin mutating requests with 403", async () => {
    const req = new NextRequest("https://loomvoice.amplifyapp.com/api/tapestries", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "loomvoice.amplifyapp.com",
        Origin: "https://evil.example",
      },
      body: JSON.stringify({}),
    });
    expect((await postTapestry(req)).status).toBe(403);
  });

  it("parses __Host- session cookies and skips empty Max-Age=0 clear cookies", () => {
    const parsed = parseUpstreamSetCookies([
      "__Host-amplifygen3.session_token=; Path=/; Max-Age=0; HttpOnly; Secure",
      "__Host-amplifygen3.session_token=abc%2Fdef%3D123; Path=/; Max-Age=604800; HttpOnly; Secure; SameSite=Lax",
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].name).toBe("__Host-amplifygen3.session_token");
    expect(parsed[0].value).toBe("abc/def=123");
    expect(parsed[0].httpOnly).toBe(true);
    expect(parsed[0].secure).toBe(true);
    expect(parsed[0].maxAge).toBe(604800);
  });

  it("enforces sliding-window rate limits", () => {
    expect(checkRateLimit("ip:1", 2).allowed).toBe(true);
    expect(checkRateLimit("ip:1", 2).allowed).toBe(true);
    const third = checkRateLimit("ip:1", 2);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSec).toBeGreaterThanOrEqual(1);
  });
});
