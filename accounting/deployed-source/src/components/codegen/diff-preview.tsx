"use client";

import { useState } from "react";
import type { StagedSession, StagedEdit } from "@/lib/codegen/staging";

// ── Simple line-by-line diff ───────────────────────────────────

interface DiffLine {
  type: "added" | "removed" | "unchanged";
  text: string;
}

function computeDiff(original: string | null, modified: string): DiffLine[] {
  if (!original) {
    return modified
      .split("\n")
      .map((text) => ({ type: "added" as const, text }));
  }

  const oldLines = original.split("\n");
  const newLines = modified.split("\n");
  const result: DiffLine[] = [];

  // Simple LCS-based diff for reasonable file sizes
  const max = oldLines.length + newLines.length;
  const v = new Map<number, number>();
  const trace: Map<number, number>[] = [];

  v.set(1, 0);
  outer: for (let d = 0; d <= max; d++) {
    trace.push(new Map(v));
    for (let k = -d; k <= d; k += 2) {
      let x: number;
      if (k === -d || (k !== d && (v.get(k - 1) ?? 0) < (v.get(k + 1) ?? 0))) {
        x = v.get(k + 1) ?? 0;
      } else {
        x = (v.get(k - 1) ?? 0) + 1;
      }
      let y = x - k;
      while (x < oldLines.length && y < newLines.length && oldLines[x] === newLines[y]) {
        x++;
        y++;
      }
      v.set(k, x);
      if (x >= oldLines.length && y >= newLines.length) break outer;
    }
  }

  // Backtrack to build edit script
  let x = oldLines.length;
  let y = newLines.length;
  const edits: Array<"insert" | "delete" | "equal"> = [];

  for (let d = trace.length - 1; d >= 0; d--) {
    const k = x - y;
    const prev = trace[d];
    let prevK: number;

    if (k === -d || (k !== d && (prev.get(k - 1) ?? 0) < (prev.get(k + 1) ?? 0))) {
      prevK = k + 1;
    } else {
      prevK = k - 1;
    }

    const prevX = prev.get(prevK) ?? 0;
    const prevY = prevX - prevK;

    while (x > prevX && y > prevY) {
      edits.push("equal");
      x--;
      y--;
    }

    if (d > 0) {
      if (x === prevX) {
        edits.push("insert");
        y--;
      } else {
        edits.push("delete");
        x--;
      }
    }
  }

  edits.reverse();
  let oi = 0;
  let ni = 0;
  for (const op of edits) {
    if (op === "equal") {
      result.push({ type: "unchanged", text: oldLines[oi] });
      oi++;
      ni++;
    } else if (op === "delete") {
      result.push({ type: "removed", text: oldLines[oi] });
      oi++;
    } else {
      result.push({ type: "added", text: newLines[ni] });
      ni++;
    }
  }

  return result;
}

// ── Single edit card ───────────────────────────────────────────

interface EditCardProps {
  edit: StagedEdit;
  onAccept: () => void;
  onReject: () => void;
}

function EditCard({ edit, onAccept, onReject }: EditCardProps) {
  const [expanded, setExpanded] = useState(true);

  const actionLabel = {
    create: "New file",
    modify: "Modified",
    delete: "Deleted",
  }[edit.action];

  const actionColor = {
    create: "text-green-700 bg-green-50",
    modify: "text-amber-700 bg-amber-50",
    delete: "text-red-700 bg-red-50",
  }[edit.action];

  const statusColor = {
    pending: "text-[var(--color-text-secondary)]",
    accepted: "text-green-600",
    rejected: "text-red-600",
  }[edit.status];

  const diff =
    edit.action === "delete"
      ? (edit.originalContent ?? "").split("\n").map((text) => ({
          type: "removed" as const,
          text,
        }))
      : computeDiff(edit.originalContent, edit.content ?? "");

  const addedCount = diff.filter((l) => l.type === "added").length;
  const removedCount = diff.filter((l) => l.type === "removed").length;

  return (
    <div className="border border-[var(--color-border)] rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 bg-[var(--color-surface-secondary)]">
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] w-5"
        >
          {expanded ? "▼" : "▶"}
        </button>

        <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${actionColor}`}>
          {actionLabel}
        </span>

        <span className="text-sm font-mono text-[var(--color-text-primary)] truncate flex-1">
          {edit.filePath}
        </span>

        {addedCount > 0 && (
          <span className="text-xs text-green-600">+{addedCount}</span>
        )}
        {removedCount > 0 && (
          <span className="text-xs text-red-600">-{removedCount}</span>
        )}

        <span className={`text-xs font-medium capitalize ${statusColor}`}>
          {edit.status}
        </span>

        {edit.status === "pending" && (
          <div className="flex gap-1 ml-1">
            <button
              onClick={onAccept}
              className="px-2 py-0.5 text-[10px] font-medium rounded bg-green-600 text-white hover:bg-green-700 transition-colors"
            >
              Accept
            </button>
            <button
              onClick={onReject}
              className="px-2 py-0.5 text-[10px] font-medium rounded bg-red-600 text-white hover:bg-red-700 transition-colors"
            >
              Reject
            </button>
          </div>
        )}
      </div>

      {/* Explanation */}
      <div className="px-3 py-1.5 text-xs text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
        {edit.explanation}
      </div>

      {/* Diff */}
      {expanded && (
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <pre className="text-xs font-mono leading-relaxed">
            {diff.map((line, i) => {
              const bg =
                line.type === "added"
                  ? "bg-green-50 dark:bg-green-950/30"
                  : line.type === "removed"
                    ? "bg-red-50 dark:bg-red-950/30"
                    : "";
              const prefix =
                line.type === "added"
                  ? "+"
                  : line.type === "removed"
                    ? "-"
                    : " ";
              const color =
                line.type === "added"
                  ? "text-green-700 dark:text-green-400"
                  : line.type === "removed"
                    ? "text-red-700 dark:text-red-400"
                    : "text-[var(--color-text-primary)]";

              return (
                <div key={i} className={`px-3 ${bg}`}>
                  <span className="inline-block w-10 text-right pr-3 text-[var(--color-text-tertiary)] select-none">
                    {i + 1}
                  </span>
                  <span className={color}>
                    {prefix} {line.text}
                  </span>
                </div>
              );
            })}
          </pre>
        </div>
      )}
    </div>
  );
}

// ── Main preview panel ─────────────────────────────────────────

interface DiffPreviewProps {
  session: StagedSession;
  onReviewEdit: (editId: string, status: "accepted" | "rejected") => void;
  onAcceptAll: () => void;
  onRejectAll: () => void;
  onApply: () => void;
  applying?: boolean;
}

export function DiffPreview({
  session,
  onReviewEdit,
  onAcceptAll,
  onRejectAll,
  onApply,
  applying,
}: DiffPreviewProps) {
  const pendingCount = session.edits.filter((e) => e.status === "pending").length;
  const acceptedCount = session.edits.filter((e) => e.status === "accepted").length;
  const canApply = acceptedCount > 0 && pendingCount === 0;

  return (
    <div className="space-y-4">
      {/* Session header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Code Changes
          </h3>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            {session.summary}
          </p>
          <p className="text-[10px] text-[var(--color-text-tertiary)] mt-1">
            {session.edits.length} file(s) &middot; Provider: {session.provider}
          </p>
        </div>

        <div className="flex gap-2 shrink-0">
          {pendingCount > 0 && (
            <>
              <button
                onClick={onAcceptAll}
                className="px-3 py-1.5 text-xs font-medium rounded bg-green-600 text-white hover:bg-green-700 transition-colors"
              >
                Accept All
              </button>
              <button
                onClick={onRejectAll}
                className="px-3 py-1.5 text-xs font-medium rounded bg-[var(--color-surface-tertiary)] text-[var(--color-text-primary)] hover:bg-[var(--color-border)] transition-colors"
              >
                Reject All
              </button>
            </>
          )}
          {canApply && (
            <button
              onClick={onApply}
              disabled={applying}
              className="px-3 py-1.5 text-xs font-medium rounded bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {applying ? "Applying…" : "Apply Changes"}
            </button>
          )}
        </div>
      </div>

      {/* Edit cards */}
      <div className="space-y-3">
        {session.edits.map((edit) => (
          <EditCard
            key={edit.id}
            edit={edit}
            onAccept={() => onReviewEdit(edit.id, "accepted")}
            onReject={() => onReviewEdit(edit.id, "rejected")}
          />
        ))}
      </div>
    </div>
  );
}
