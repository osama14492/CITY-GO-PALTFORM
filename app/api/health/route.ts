import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const databaseConfigured = Boolean(process.env.DATABASE_URL);
  let database: "not_configured" | "connected" | "unavailable" =
    databaseConfigured ? "unavailable" : "not_configured";

  if (databaseConfigured) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      database = "connected";
    } catch {
      database = "unavailable";
    }
  }

  const ready = database === "connected";

  return NextResponse.json(
    {
      service: "CITY GO API",
      status: ready ? "ready" : "not_ready",
      timestamp: new Date().toISOString(),
      checks: {
        application: "ok",
        database,
      },
      note: ready
        ? "Database connection verified. Business features remain gated until their launch approvals."
        : "API foundation is deployed, but database connectivity is not configured. No customer data is being processed.",
    },
    {
      status: ready ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
