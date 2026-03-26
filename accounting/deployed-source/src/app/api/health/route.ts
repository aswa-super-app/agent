import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveTarget } from "@/lib/db/config";

export async function GET() {
  let dbStatus: "ok" | "error" = "error";
  let dbLatencyMs = -1;

  try {
    const start = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    dbLatencyMs = Date.now() - start;
    dbStatus = "ok";
  } catch {
    // DB unreachable — report but don't crash
  }

  const status = dbStatus === "ok" ? "ok" : "degraded";

  return NextResponse.json(
    {
      status,
      service: "aswa-accounting",
      timestamp: new Date().toISOString(),
      database: {
        status: dbStatus,
        latencyMs: dbLatencyMs,
        target: getActiveTarget(),
      },
    },
    { status: dbStatus === "ok" ? 200 : 503 },
  );
}
