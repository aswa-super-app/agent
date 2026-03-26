// ═══════════════════════════════════════════════════════════════
// Self-Coding API Route
// POST /api/codegen          — Generate + stage code changes
// GET  /api/codegen          — List staged sessions
// POST /api/codegen/review   — Accept/reject edits (via body)
// POST /api/codegen/apply    — Apply accepted edits to disk
// ═══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { requireRole, isAuthError } from "@/lib/auth";
import { generateCode } from "@/lib/codegen/engine";
import { readProjectFiles } from "@/lib/codegen/file-ops";
import {
  stageEdits,
  getStagedSessions,
  getStagedSession,
  reviewEdit,
  bulkReview,
  removeStagedSession,
} from "@/lib/codegen/staging";
import {
  writeProjectFile,
  deleteProjectFile,
} from "@/lib/codegen/file-ops";

// ── POST: Generate code changes ────────────────────────────────

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  try {
    const body = await request.json();
    const { action } = body as { action?: string };

    // Route to sub-actions
    if (action === "review") return handleReview(body);
    if (action === "apply") return handleApply(body);

    // Default: generate code
    return handleGenerate(body);
  } catch (err) {
    console.error("[codegen] Error:", err);
    return NextResponse.json({ error: "Code generation failed" }, { status: 500 });
  }
}

// ── GET: List staged sessions ──────────────────────────────────

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const sessions = await getStagedSessions();
  return NextResponse.json({ sessions });
}

// ── Sub-handlers ───────────────────────────────────────────────

async function handleGenerate(body: Record<string, unknown>) {
  const { prompt, filePaths } = body as {
    prompt?: string;
    filePaths?: string[];
  };

  if (!prompt || typeof prompt !== "string" || prompt.trim().length === 0) {
    return NextResponse.json(
      { error: "prompt is required" },
      { status: 400 },
    );
  }

  // Read current file contents for context
  const fileContexts =
    Array.isArray(filePaths) && filePaths.length > 0
      ? await readProjectFiles(filePaths)
      : undefined;

  const result = await generateCode(prompt, fileContexts);

  if (result.edits.length === 0) {
    return NextResponse.json({
      message: result.summary,
      provider: result.provider,
      edits: [],
    });
  }

  // Stage the edits for review
  const session = await stageEdits(
    prompt,
    result.edits,
    result.summary,
    result.provider,
  );

  return NextResponse.json({ session });
}

async function handleReview(body: Record<string, unknown>) {
  const { sessionId, editId, status, bulk } = body as {
    sessionId?: string;
    editId?: string;
    status?: "accepted" | "rejected";
    bulk?: boolean;
  };

  if (!sessionId || !status || !["accepted", "rejected"].includes(status)) {
    return NextResponse.json(
      { error: "sessionId and status (accepted|rejected) are required" },
      { status: 400 },
    );
  }

  const session = bulk
    ? await bulkReview(sessionId, status)
    : editId
      ? await reviewEdit(sessionId, editId, status)
      : null;

  if (!session) {
    return NextResponse.json(
      { error: "Session or edit not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({ session });
}

async function handleApply(body: Record<string, unknown>) {
  const { sessionId } = body as { sessionId?: string };

  if (!sessionId) {
    return NextResponse.json(
      { error: "sessionId is required" },
      { status: 400 },
    );
  }

  const session = await getStagedSession(sessionId);
  if (!session) {
    return NextResponse.json(
      { error: "Session not found" },
      { status: 404 },
    );
  }

  // Only apply accepted edits
  const accepted = session.edits.filter((e) => e.status === "accepted");
  if (accepted.length === 0) {
    return NextResponse.json(
      { error: "No accepted edits to apply" },
      { status: 400 },
    );
  }

  const applied: string[] = [];
  const errors: Array<{ filePath: string; error: string }> = [];

  for (const edit of accepted) {
    try {
      if (edit.action === "delete") {
        await deleteProjectFile(edit.filePath);
      } else if (edit.content) {
        await writeProjectFile(edit.filePath, edit.content);
      }
      applied.push(edit.filePath);
    } catch (err) {
      console.error(`[codegen] apply error for ${edit.filePath}:`, err);
      errors.push({
        filePath: edit.filePath,
        error: "Failed to apply edit",
      });
    }
  }

  // Clean up the session after applying
  await removeStagedSession(sessionId);

  return NextResponse.json({
    applied,
    errors,
    message: `Applied ${applied.length} file(s)${errors.length > 0 ? `, ${errors.length} error(s)` : ""}`,
  });
}
