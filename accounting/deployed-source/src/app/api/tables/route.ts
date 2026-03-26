import { NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MODEL_MAP } from "@/lib/chat-tools";

/** GET /api/tables — returns row counts for every table */
export async function GET(request: Request) {
  const auth = requireAuth(request);
  if (isAuthError(auth)) return auth;

  const entries = Object.entries(MODEL_MAP);
  const counts = await Promise.all(
    entries.map(async ([name, def]) => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const count = await (def.delegate as any).count();
        return { table: name, count };
      } catch {
        return { table: name, count: 0 };
      }
    })
  );

  return NextResponse.json(counts);
}
