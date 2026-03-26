// ═══════════════════════════════════════════════════════════════
// Learning API Routes
// Admin endpoints for managing the self-learning pipeline:
// training data, Ollama models, and GCP sync.
//
// GET  /api/learning          — Dashboard: stats + model status
// POST /api/learning          — Actions: export, fine-tune,
//                               upload, download, clear, pull
// ═══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { requireRole, isAuthError } from "@/lib/auth";
import {
  getTrainingStats,
  exportForOllama,
  clearTrainingData,
  getTrainingFileSize,
  rateExample,
} from "@/lib/ai/training-collector";
import {
  getModelStatus,
  createFineTunedModel,
  deleteModel,
  pullModel,
} from "@/lib/ai/ollama-manager";
import {
  uploadTrainingData,
  downloadTrainingData,
  listTrainingVersions,
  checkGCSHealth,
} from "@/lib/ai/training-sync";

// ── GET: Learning dashboard ────────────────────────────────────

export async function GET(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  const [trainingStats, modelStatus, gcsHealth, fileSize, versions] =
    await Promise.all([
      getTrainingStats(),
      getModelStatus(),
      checkGCSHealth(),
      getTrainingFileSize(),
      listTrainingVersions(),
    ]);

  return NextResponse.json({
    training: {
      ...trainingStats,
      fileSizeBytes: fileSize,
    },
    model: modelStatus,
    gcs: {
      ...gcsHealth,
      versions: versions.slice(0, 20), // Last 20 versions
    },
  });
}

// ── POST: Learning actions ─────────────────────────────────────

export async function POST(request: NextRequest) {
  const auth = await requireRole(request, ["admin"]);
  if (isAuthError(auth)) return auth;

  try {
    const body = await request.json();
    const { action } = body as { action?: string };

    switch (action) {
      case "export":
        return handleExport(body);
      case "rate":
        return handleRate(body);
      case "fine-tune":
        return handleFineTune(body);
      case "upload":
        return handleUpload();
      case "download":
        return handleDownload(body);
      case "clear":
        return handleClear();
      case "pull-model":
        return handlePullModel(body);
      case "delete-model":
        return handleDeleteModel(body);
      default:
        return NextResponse.json(
          {
            error: `Unknown action: ${action}. Valid: export, rate, fine-tune, upload, download, clear, pull-model, delete-model`,
          },
          { status: 400 },
        );
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Learning action failed" },
      { status: 500 },
    );
  }
}

// ── Action Handlers ────────────────────────────────────────────

async function handleExport(body: Record<string, unknown>) {
  const tags = body.tags as string[] | undefined;
  const quality = body.quality as string | undefined;
  const exported = await exportForOllama({ tags, quality });
  const lineCount = exported.split("\n").filter((l) => l.trim()).length;

  return NextResponse.json({
    message: `Exported ${lineCount} training examples in Ollama format`,
    lineCount,
    preview: exported.split("\n").slice(0, 3).join("\n"),
  });
}

async function handleFineTune(body: Record<string, unknown>) {
  const systemPrompt = body.systemPrompt as string | undefined;
  const temperature = body.temperature as number | undefined;
  const contextLength = body.contextLength as number | undefined;
  const baseModel = body.baseModel as string | undefined;

  const result = await createFineTunedModel({
    baseModel,
    systemPrompt,
    temperature,
    contextLength,
  });

  return NextResponse.json(result, {
    status: result.success ? 200 : 500,
  });
}

async function handleUpload() {
  const result = await uploadTrainingData();
  return NextResponse.json(result, {
    status: result.success ? 200 : 500,
  });
}

async function handleDownload(body: Record<string, unknown>) {
  const mode = (body.mode as "replace" | "merge") || "merge";
  const result = await downloadTrainingData(mode);
  return NextResponse.json(result, {
    status: result.success ? 200 : 500,
  });
}

async function handleClear() {
  await clearTrainingData();
  return NextResponse.json({
    message: "Training data cleared",
  });
}

async function handlePullModel(body: Record<string, unknown>) {
  const name = body.model as string;
  if (!name) {
    return NextResponse.json(
      { error: "model name is required" },
      { status: 400 },
    );
  }
  const result = await pullModel(name);
  return NextResponse.json(result, {
    status: result.success ? 200 : 500,
  });
}

async function handleDeleteModel(body: Record<string, unknown>) {
  const name = body.model as string;
  if (!name) {
    return NextResponse.json(
      { error: "model name is required" },
      { status: 400 },
    );
  }
  const result = await deleteModel(name);
  return NextResponse.json(result, {
    status: result.success ? 200 : 500,
  });
}

async function handleRate(body: Record<string, unknown>) {
  const userMessage = body.userMessage as string;
  const quality = body.quality as "thumbs_up" | "thumbs_down";

  if (!userMessage || !quality || !["thumbs_up", "thumbs_down"].includes(quality)) {
    return NextResponse.json(
      { error: "userMessage and quality (thumbs_up|thumbs_down) are required" },
      { status: 400 },
    );
  }

  const updated = await rateExample(userMessage, quality);
  return NextResponse.json({
    message: updated ? "Rating recorded" : "No matching example found",
    updated,
  });
}
