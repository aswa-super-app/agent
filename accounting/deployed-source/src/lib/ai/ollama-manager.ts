// ═══════════════════════════════════════════════════════════════
// Ollama Model Manager
// Manages local Ollama models: listing, creation from Modelfile,
// fine-tuning orchestration, and model lifecycle.
// ═══════════════════════════════════════════════════════════════

import { writeFile, mkdir } from "fs/promises";
import { join } from "path";

// ── Config ─────────────────────────────────────────────────────

const OLLAMA_ENDPOINT =
  process.env.OLLAMA_ENDPOINT || "http://localhost:11434";
const BASE_MODEL = process.env.OLLAMA_MODEL || "llama3.1:8b";
const FINE_TUNED_MODEL = "aswa-agent:latest";
const MODELS_DIR = join(process.cwd(), ".training", "models");
const REQUEST_TIMEOUT = 60_000; // 60s for model operations

// ── Types ──────────────────────────────────────────────────────

export interface OllamaModel {
  name: string;
  size: number;
  digest: string;
  modifiedAt: string;
}

export interface ModelStatus {
  available: boolean;
  endpoint: string;
  baseModel: string;
  fineTunedModel: string;
  models: OllamaModel[];
  hasFineTuned: boolean;
}

export interface FineTuneConfig {
  /** Base model to derive from */
  baseModel?: string;
  /** Custom system prompt baked into the model */
  systemPrompt?: string;
  /** Temperature for fine-tuned model */
  temperature?: number;
  /** Context window size */
  contextLength?: number;
  /** Training data file path (JSONL) */
  trainingDataPath?: string;
}

// ── Ollama API Helpers ─────────────────────────────────────────

async function ollamaFetch(
  path: string,
  options?: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    return await fetch(`${OLLAMA_ENDPOINT}${path}`, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

// ── Model Operations ───────────────────────────────────────────

/** Check if Ollama is reachable. */
export async function isOllamaAvailable(): Promise<boolean> {
  try {
    const res = await ollamaFetch("/api/tags");
    return res.ok;
  } catch {
    return false;
  }
}

/** List all local Ollama models. */
export async function listModels(): Promise<OllamaModel[]> {
  const res = await ollamaFetch("/api/tags");
  if (!res.ok) throw new Error(`Ollama /api/tags failed: ${res.status}`);
  const data = (await res.json()) as {
    models?: Array<{
      name: string;
      size: number;
      digest: string;
      modified_at: string;
    }>;
  };
  return (data.models || []).map((m) => ({
    name: m.name,
    size: m.size,
    digest: m.digest,
    modifiedAt: m.modified_at,
  }));
}

/** Get comprehensive model status. */
export async function getModelStatus(): Promise<ModelStatus> {
  const available = await isOllamaAvailable();
  if (!available) {
    return {
      available: false,
      endpoint: OLLAMA_ENDPOINT,
      baseModel: BASE_MODEL,
      fineTunedModel: FINE_TUNED_MODEL,
      models: [],
      hasFineTuned: false,
    };
  }

  const models = await listModels();
  const hasFineTuned = models.some(
    (m) => m.name === FINE_TUNED_MODEL || m.name.startsWith("aswa-agent"),
  );

  return {
    available,
    endpoint: OLLAMA_ENDPOINT,
    baseModel: BASE_MODEL,
    fineTunedModel: FINE_TUNED_MODEL,
    models,
    hasFineTuned,
  };
}

// ── Modelfile Generation ───────────────────────────────────────

const DEFAULT_SYSTEM_PROMPT = `You are ASWA Agent, the AI assistant for ASWA Advisory Sdn Bhd's accounting and insurance brokerage management system. You have deep knowledge of:
- Malaysian insurance brokerage workflows (submissions, commissions, BSC holdbacks, remittances)
- Double-entry accounting (MFRS/IFRS compliant)
- The ASWA application stack (Next.js, Prisma, PostgreSQL)
- All 37 database tables and their relationships
Always respond professionally, use MYR for currency, and format numbers with commas and 2 decimal places.`;

/**
 * Generate an Ollama Modelfile for creating a fine-tuned model.
 */
export function generateModelfile(config: FineTuneConfig = {}): string {
  const base = config.baseModel || BASE_MODEL;
  const system = config.systemPrompt || DEFAULT_SYSTEM_PROMPT;
  const temp = config.temperature ?? 0.3;
  const ctx = config.contextLength ?? 4096;

  return [
    `FROM ${base}`,
    "",
    `SYSTEM """${system}"""`,
    "",
    `PARAMETER temperature ${temp}`,
    `PARAMETER num_ctx ${ctx}`,
    `PARAMETER stop "<|eot_id|>"`,
    `PARAMETER stop "<|end_of_text|>"`,
    "",
    "# ASWA Agent fine-tuned model",
    `# Base: ${base}`,
    `# Created: ${new Date().toISOString()}`,
  ].join("\n");
}

/**
 * Save a Modelfile to disk and create the model in Ollama.
 * This uses the Ollama /api/create endpoint.
 */
export async function createFineTunedModel(
  config: FineTuneConfig = {},
): Promise<{ success: boolean; message: string }> {
  const available = await isOllamaAvailable();
  if (!available) {
    return { success: false, message: "Ollama is not available" };
  }

  // Generate and save Modelfile
  await mkdir(MODELS_DIR, { recursive: true });
  const modelfile = generateModelfile(config);
  const modelfilePath = join(MODELS_DIR, "Modelfile.aswa");
  await writeFile(modelfilePath, modelfile, "utf-8");

  // Create model via Ollama API
  const res = await ollamaFetch("/api/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: FINE_TUNED_MODEL,
      modelfile,
      stream: false,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    return { success: false, message: `Model creation failed: ${err}` };
  }

  return {
    success: true,
    message: `Model ${FINE_TUNED_MODEL} created from ${config.baseModel || BASE_MODEL}`,
  };
}

/** Delete a model from Ollama. */
export async function deleteModel(
  name: string,
): Promise<{ success: boolean; message: string }> {
  const res = await ollamaFetch("/api/delete", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });

  if (!res.ok) {
    return { success: false, message: `Delete failed: ${res.status}` };
  }
  return { success: true, message: `Model ${name} deleted` };
}

/** Pull a model from the Ollama registry. */
export async function pullModel(
  name: string,
): Promise<{ success: boolean; message: string }> {
  const res = await ollamaFetch("/api/pull", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, stream: false }),
  });

  if (!res.ok) {
    return { success: false, message: `Pull failed: ${res.status}` };
  }
  return { success: true, message: `Model ${name} pulled successfully` };
}
