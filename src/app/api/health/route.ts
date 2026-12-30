import { NextResponse } from "next/server";
import { isBackendConfigured } from "@/lib/amplify-data";

export const dynamic = "force-dynamic";

export async function GET() {
  const backendConfigured = isBackendConfigured();
  return NextResponse.json(
    {
      ok: true,
      service: "loomvoice",
      backendConfigured,
      region: process.env.AWS_REGION ?? "us-east-1",
      storage: "AWS Amplify Gen 3 Managed PostgreSQL 17",
      extensions: ["vector", "pg_trgm"],
      estimatedMonthlyCostUsd: 0,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
