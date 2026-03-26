"use client";

import { useState } from "react";
import { KpiCard } from "@/components/ui/kpi-card";
import { CardSkeleton } from "@/components/ui/skeleton";
import { useFetch } from "@/hooks/use-fetch";
import { apiPost } from "@/hooks/use-api-client";

// ── Types ──────────────────────────────────────────────────────

interface TrainingStats {
  totalExamples: number;
  providers: Record<string, number>;
  tags: Record<string, number>;
  fileSizeBytes: number;
}

interface ModelStatus {
  available: boolean;
  fineTunedExists: boolean;
  fineTunedModel: string;
  baseModel: string;
  models: Array<{ name: string; size: number; modifiedAt: string }>;
}

interface GCSHealth {
  available: boolean;
  bucket: string;
  error?: string;
  versions: Array<{ name: string; updated: string; size: string }>;
}

interface LearningDashboard {
  training: TrainingStats;
  model: ModelStatus;
  gcs: GCSHealth;
}

// ── Helpers ────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

// ── Page ───────────────────────────────────────────────────────

export default function LearningPage() {
  const { data, loading, refetch } = useFetch<LearningDashboard>(
    "/api/learning",
    {
      training: { totalExamples: 0, providers: {}, tags: {}, fileSizeBytes: 0 },
      model: { available: false, fineTunedExists: false, fineTunedModel: "", baseModel: "", models: [] },
      gcs: { available: false, bucket: "", versions: [] },
    },
  );
  const [acting, setActing] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const runAction = async (action: string, extra?: Record<string, unknown>) => {
    setActing(true);
    setMessage(null);
    try {
      const result = await apiPost<{ message?: string; error?: string }>(
        "/api/learning",
        { action, ...extra },
      );
      setMessage({
        type: result.error ? "error" : "success",
        text: result.message || result.error || "Done",
      });
      refetch();
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Action failed",
      });
    } finally {
      setActing(false);
    }
  };

  const { training, model, gcs } = data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Learning &amp; Models</h1>
        <p className="text-sm text-gray-500">
          Manage training data, fine-tune local Ollama models, and sync with cloud storage.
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
          <KpiCard label="Training Examples" value={training.totalExamples} />
          <KpiCard
            label="Data Size"
            value={formatBytes(training.fileSizeBytes)}
          />
          <KpiCard
            label="Ollama"
            value={model.available ? "Connected" : "Offline"}
            accent={model.available ? "success" : "danger"}
          />
          <KpiCard
            label="GCS Sync"
            value={gcs.available ? "Ready" : "Unavailable"}
            accent={gcs.available ? "success" : "warning"}
          />
        </div>
      )}

      {/* Training Data Section */}
      <section className="bg-white border border-gray-200 rounded-lg p-4 space-y-4">
        <h2 className="text-sm font-medium text-gray-900">Training Data</h2>

        {/* Provider breakdown */}
        {Object.keys(training.providers).length > 0 && (
          <div>
            <p className="text-xs text-gray-500 mb-1">By Provider</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(training.providers).map(([provider, count]) => (
                <span
                  key={provider}
                  className="inline-flex items-center rounded-md bg-gray-100 px-2 py-1 text-xs font-medium text-gray-600"
                >
                  {provider}: {count}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Tag breakdown */}
        {Object.keys(training.tags).length > 0 && (
          <div>
            <p className="text-xs text-gray-500 mb-1">By Domain</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(training.tags)
                .sort(([, a], [, b]) => b - a)
                .map(([tag, count]) => (
                  <span
                    key={tag}
                    className="inline-flex items-center rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-600"
                  >
                    {tag}: {count}
                  </span>
                ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
          <button
            onClick={() => runAction("export")}
            disabled={acting || training.totalExamples === 0}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Export for Ollama
          </button>
          <button
            onClick={() => runAction("upload")}
            disabled={acting || training.totalExamples === 0 || !gcs.available}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Upload to GCS
          </button>
          <button
            onClick={() => runAction("download", { mode: "merge" })}
            disabled={acting || !gcs.available}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Download from GCS
          </button>
          <button
            onClick={() => {
              if (confirm("Clear all local training data? This cannot be undone.")) {
                runAction("clear");
              }
            }}
            disabled={acting || training.totalExamples === 0}
            className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            Clear Data
          </button>
        </div>
      </section>

      {/* Ollama Models Section */}
      <section className="bg-white border border-gray-200 rounded-lg p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-gray-900">Ollama Models</h2>
          {model.available && (
            <span className="inline-flex items-center gap-1.5 text-xs text-green-600">
              <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
              Connected
            </span>
          )}
        </div>

        {!model.available ? (
          <p className="text-sm text-gray-500">
            Ollama is not running. Start it locally to manage models.
          </p>
        ) : (
          <>
            {/* Model list */}
            <div className="space-y-2">
              {model.models.length === 0 ? (
                <p className="text-xs text-gray-500">No models installed.</p>
              ) : (
                model.models.map((m) => (
                  <div
                    key={m.name}
                    className="flex items-center justify-between rounded-md border border-gray-100 px-3 py-2"
                  >
                    <div>
                      <span className="text-sm font-medium text-gray-900">{m.name}</span>
                      <span className="ml-2 text-xs text-gray-500">
                        {formatBytes(m.size)}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      {m.name === model.fineTunedModel && (
                        <span className="text-xs text-blue-600 font-medium">Fine-tuned</span>
                      )}
                      <button
                        onClick={() => runAction("delete-model", { model: m.name })}
                        disabled={acting}
                        className="text-xs text-red-500 hover:underline disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Model actions */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
              <button
                onClick={() => runAction("fine-tune")}
                disabled={acting || training.totalExamples === 0}
                className="rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50"
              >
                {model.fineTunedExists ? "Rebuild Fine-tuned Model" : "Create Fine-tuned Model"}
              </button>
              <button
                onClick={() => runAction("pull-model", { model: model.baseModel })}
                disabled={acting}
                className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Pull {model.baseModel}
              </button>
            </div>
          </>
        )}
      </section>

      {/* GCS Versions Section */}
      {gcs.available && gcs.versions.length > 0 && (
        <section className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
          <h2 className="text-sm font-medium text-gray-900">Cloud Backup Versions</h2>
          <div className="space-y-1">
            {gcs.versions.map((v) => (
              <div
                key={v.name}
                className="flex items-center justify-between text-xs text-gray-600 py-1"
              >
                <span className="font-mono truncate max-w-[60%]">{v.name}</span>
                <div className="flex gap-4">
                  <span>{v.size}</span>
                  <span className="text-gray-400">
                    {new Date(v.updated).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
