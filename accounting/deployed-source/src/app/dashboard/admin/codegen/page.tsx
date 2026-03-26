"use client";

import { useState } from "react";
import { KpiCard } from "@/components/ui/kpi-card";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { DataTable, Thead, Th, Td, Tbody } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost } from "@/hooks/use-api-client";
import { DiffPreview } from "@/components/codegen/diff-preview";
import type { StagedSession } from "@/lib/codegen/staging";

// ── Page ───────────────────────────────────────────────────────

export default function CodegenPage() {
  const {
    data: sessionsData,
    loading,
    refetch,
  } = useFetch<{ sessions: StagedSession[] }>("/api/codegen", { sessions: [] });
  const sessions = sessionsData.sessions;
  const [selectedSession, setSelectedSession] = useState<StagedSession | null>(null);
  const [prompt, setPrompt] = useState("");
  const [filePaths, setFilePaths] = useState("");
  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Stats
  const totalSessions = sessions.length;
  const totalEdits = sessions.reduce((s, sess) => s + sess.edits.length, 0);
  const pendingEdits = sessions.reduce(
    (s, sess) => s + sess.edits.filter((e) => e.status === "pending").length,
    0,
  );
  const acceptedEdits = sessions.reduce(
    (s, sess) => s + sess.edits.filter((e) => e.status === "accepted").length,
    0,
  );

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setGenerating(true);
    setMessage(null);
    try {
      const paths = filePaths
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      await apiPost("/api/codegen", {
        prompt: prompt.trim(),
        filePaths: paths.length > 0 ? paths : undefined,
      });
      setPrompt("");
      setFilePaths("");
      refetch();
      setMessage({ type: "success", text: "Code changes generated and staged for review" });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Generation failed",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleReview = async (
    sessionId: string,
    editId: string | undefined,
    status: "accepted" | "rejected",
    bulk?: boolean,
  ) => {
    try {
      await apiPost("/api/codegen", {
        action: "review",
        sessionId,
        editId,
        status,
        bulk,
      });
      refetch();
      // Update selected session if it's open
      if (selectedSession?.id === sessionId) {
        const updated = sessions.find((s) => s.id === sessionId);
        if (updated) setSelectedSession(updated);
      }
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Review failed",
      });
    }
  };

  const handleApply = async (sessionId: string) => {
    setApplying(true);
    try {
      const result = await apiPost<{ message: string; applied: string[]; errors: Array<{ filePath: string; error: string }> }>(
        "/api/codegen",
        { action: "apply", sessionId },
      );
      setSelectedSession(null);
      refetch();
      setMessage({ type: "success", text: result.message });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Apply failed",
      });
    } finally {
      setApplying(false);
    }
  };

  // ── Diff preview overlay ─────────────────────────────────────

  if (selectedSession) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => setSelectedSession(null)}
          className="text-sm text-blue-600 hover:underline"
        >
          &larr; Back to sessions
        </button>
        <DiffPreview
          session={selectedSession}
          onReviewEdit={(editId, status) => handleReview(selectedSession.id, editId, status)}
          onAcceptAll={() => handleReview(selectedSession.id, undefined, "accepted", true)}
          onRejectAll={() => handleReview(selectedSession.id, undefined, "rejected", true)}
          onApply={() => handleApply(selectedSession.id)}
          applying={applying}
        />
      </div>
    );
  }

  // ── Main list view ───────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Code Generation</h1>
        <p className="text-sm text-gray-500">
          Generate, review, and apply AI-produced code changes.
        </p>
      </div>

      {/* Message */}
      {message && (
        <div
          className={`rounded-md px-4 py-3 text-sm ${
            message.type === "success"
              ? "bg-green-50 text-green-700 border border-green-200"
              : "bg-red-50 text-red-700 border border-red-200"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* KPI Row */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <KpiCard label="Sessions" value={totalSessions} />
          <KpiCard label="Total Edits" value={totalEdits} />
          <KpiCard label="Pending" value={pendingEdits} accent={pendingEdits > 0 ? "warning" : "default"} />
          <KpiCard label="Accepted" value={acceptedEdits} accent={acceptedEdits > 0 ? "success" : "default"} />
        </div>
      )}

      {/* Generate Form */}
      <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
        <h2 className="text-sm font-medium text-gray-900">New Code Request</h2>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe the code changes you need..."
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 min-h-[80px]"
          rows={3}
        />
        <input
          type="text"
          value={filePaths}
          onChange={(e) => setFilePaths(e.target.value)}
          placeholder="File paths for context (comma-separated, optional)"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
        />
        <button
          onClick={handleGenerate}
          disabled={generating || !prompt.trim()}
          className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {generating ? "Generating..." : "Generate"}
        </button>
      </div>

      {/* Sessions Table */}
      {loading ? (
        <TableSkeleton />
      ) : sessions.length === 0 ? (
        <div className="text-center py-12 text-sm text-gray-500">
          No staged sessions. Generate code changes to get started.
        </div>
      ) : (
        <DataTable>
          <Thead>
            <tr>
              <Th>Request</Th>
              <Th>Provider</Th>
              <Th>Edits</Th>
              <Th>Status</Th>
              <Th>Created</Th>
              <Th>Actions</Th>
            </tr>
          </Thead>
          <Tbody>
            {sessions.map((session) => {
              const pending = session.edits.filter((e) => e.status === "pending").length;
              const accepted = session.edits.filter((e) => e.status === "accepted").length;
              const rejected = session.edits.filter((e) => e.status === "rejected").length;

              return (
                <tr key={session.id}>
                  <Td>
                    <span className="text-sm font-medium text-gray-900 line-clamp-2">
                      {session.request}
                    </span>
                    <span className="block text-xs text-gray-500 mt-0.5 line-clamp-1">
                      {session.summary}
                    </span>
                  </Td>
                  <Td>
                    <span className="text-xs font-mono text-gray-600">{session.provider}</span>
                  </Td>
                  <Td>
                    <span className="text-sm tabular-nums">{session.edits.length}</span>
                  </Td>
                  <Td>
                    <div className="flex gap-1.5 text-xs">
                      {pending > 0 && <StatusBadge status="Pending" />}
                      {accepted > 0 && <StatusBadge status="Active" />}
                      {rejected > 0 && <StatusBadge status="Cancelled" />}
                    </div>
                  </Td>
                  <Td>
                    <span className="text-xs text-gray-500">
                      {new Date(session.createdAt).toLocaleDateString()}
                    </span>
                  </Td>
                  <Td>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setSelectedSession(session)}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        Review
                      </button>
                      {accepted > 0 && (
                        <button
                          onClick={() => handleApply(session.id)}
                          disabled={applying}
                          className="text-xs text-green-600 hover:underline disabled:opacity-50"
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </Tbody>
        </DataTable>
      )}
    </div>
  );
}
