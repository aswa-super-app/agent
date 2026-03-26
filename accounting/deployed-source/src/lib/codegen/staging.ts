// ═══════════════════════════════════════════════════════════════
// Staging Manager — holds proposed code changes for review
// Changes are persisted to a JSON file so they survive restarts.
// A user reviews, then accepts/rejects per-file or in bulk.
// ═══════════════════════════════════════════════════════════════

import { readFile, writeFile, mkdir } from "fs/promises";
import { join, dirname } from "path";
import { randomUUID } from "crypto";
import type { FileEdit } from "./engine";
import { readProjectFile } from "./file-ops";

// ── Types ──────────────────────────────────────────────────────

export type EditStatus = "pending" | "accepted" | "rejected";

export interface StagedEdit extends FileEdit {
  /** Unique edit ID */
  id: string;
  /** Review status */
  status: EditStatus;
  /** Original file content before the edit (null for new files) */
  originalContent: string | null;
}

export interface StagedSession {
  /** Unique session ID */
  id: string;
  /** What the user originally asked for */
  request: string;
  /** AI-generated summary of the changes */
  summary: string;
  /** AI provider that generated the edits */
  provider: string;
  /** Staged file edits */
  edits: StagedEdit[];
  /** ISO timestamp of creation */
  createdAt: string;
  /** ISO timestamp of last action */
  updatedAt: string;
}

// ── Persistence ────────────────────────────────────────────────

const STAGING_DIR = join(process.cwd(), ".codegen");
const STAGING_FILE = join(STAGING_DIR, "staged.json");

async function loadSessions(): Promise<StagedSession[]> {
  try {
    const raw = await readFile(STAGING_FILE, "utf-8");
    return JSON.parse(raw) as StagedSession[];
  } catch {
    return [];
  }
}

async function saveSessions(sessions: StagedSession[]): Promise<void> {
  await mkdir(STAGING_DIR, { recursive: true });
  await writeFile(STAGING_FILE, JSON.stringify(sessions, null, 2), "utf-8");
}

// ── Public API ─────────────────────────────────────────────────

/**
 * Stage a set of file edits for review.
 * Captures original file contents so the user can see diffs.
 */
export async function stageEdits(
  request: string,
  edits: FileEdit[],
  summary: string,
  provider: string,
): Promise<StagedSession> {
  const stagedEdits: StagedEdit[] = await Promise.all(
    edits.map(async (edit) => {
      const original =
        edit.action === "create"
          ? null
          : await readProjectFile(edit.filePath);
      return {
        ...edit,
        id: randomUUID(),
        status: "pending" as EditStatus,
        originalContent: original,
      };
    }),
  );

  const session: StagedSession = {
    id: randomUUID(),
    request,
    summary,
    provider,
    edits: stagedEdits,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const sessions = await loadSessions();
  sessions.push(session);
  await saveSessions(sessions);

  return session;
}

/** Get all staged sessions. */
export async function getStagedSessions(): Promise<StagedSession[]> {
  return loadSessions();
}

/** Get a specific staged session by ID. */
export async function getStagedSession(
  sessionId: string,
): Promise<StagedSession | null> {
  const sessions = await loadSessions();
  return sessions.find((s) => s.id === sessionId) ?? null;
}

/**
 * Set the status of a specific edit within a session.
 * Returns the updated session, or null if not found.
 */
export async function reviewEdit(
  sessionId: string,
  editId: string,
  status: "accepted" | "rejected",
): Promise<StagedSession | null> {
  const sessions = await loadSessions();
  const session = sessions.find((s) => s.id === sessionId);
  if (!session) return null;

  const edit = session.edits.find((e) => e.id === editId);
  if (!edit) return null;

  edit.status = status;
  session.updatedAt = new Date().toISOString();
  await saveSessions(sessions);
  return session;
}

/**
 * Accept or reject all pending edits in a session at once.
 */
export async function bulkReview(
  sessionId: string,
  status: "accepted" | "rejected",
): Promise<StagedSession | null> {
  const sessions = await loadSessions();
  const session = sessions.find((s) => s.id === sessionId);
  if (!session) return null;

  for (const edit of session.edits) {
    if (edit.status === "pending") edit.status = status;
  }
  session.updatedAt = new Date().toISOString();
  await saveSessions(sessions);
  return session;
}

/** Remove a completed or fully-rejected session. */
export async function removeStagedSession(
  sessionId: string,
): Promise<boolean> {
  const sessions = await loadSessions();
  const idx = sessions.findIndex((s) => s.id === sessionId);
  if (idx === -1) return false;
  sessions.splice(idx, 1);
  await saveSessions(sessions);
  return true;
}
