// ═══════════════════════════════════════════════════════════════
// Training Data Collector
// Captures successful chat interactions as JSONL training
// examples for Ollama fine-tuning. Each example is a
// conversation turn that produced a useful result.
// ═══════════════════════════════════════════════════════════════

import { readFile, writeFile, appendFile, mkdir, stat } from "fs/promises";
import { join } from "path";
import { createHash } from "crypto";

// ── Types ──────────────────────────────────────────────────────

export interface TrainingExample {
  /** System prompt used */
  system: string;
  /** User input message */
  user: string;
  /** Assistant response that was successful */
  assistant: string;
  /** Tool calls made (for tool-use training) */
  tools?: Array<{
    name: string;
    arguments: Record<string, unknown>;
    result: string;
  }>;
  /** When this was collected */
  timestamp: string;
  /** Which AI provider generated this */
  provider: string;
  /** Quality signal: was this rated positively? */
  quality: "auto" | "thumbs_up" | "thumbs_down";
  /** Domain tags for selective fine-tuning */
  tags: string[];
}

// ── Storage ────────────────────────────────────────────────────

const TRAINING_DIR = join(process.cwd(), ".training");
const TRAINING_FILE = join(TRAINING_DIR, "examples.jsonl");
const METADATA_FILE = join(TRAINING_DIR, "metadata.json");

interface TrainingMetadata {
  totalExamples: number;
  lastCollectedAt: string;
  lastExportedAt: string | null;
  tagCounts: Record<string, number>;
}

async function ensureDir(): Promise<void> {
  await mkdir(TRAINING_DIR, { recursive: true });
}

async function loadMetadata(): Promise<TrainingMetadata> {
  try {
    const raw = await readFile(METADATA_FILE, "utf-8");
    return JSON.parse(raw) as TrainingMetadata;
  } catch {
    return {
      totalExamples: 0,
      lastCollectedAt: "",
      lastExportedAt: null,
      tagCounts: {},
    };
  }
}

async function saveMetadata(meta: TrainingMetadata): Promise<void> {
  await ensureDir();
  await writeFile(METADATA_FILE, JSON.stringify(meta, null, 2), "utf-8");
}

// ── Collection API ─────────────────────────────────────────────

/**
 * Record a successful interaction as a training example.
 * Appends a single JSONL line to the training file.
 */
export async function collectExample(
  example: TrainingExample,
): Promise<void> {
  await ensureDir();
  const line = JSON.stringify(example) + "\n";
  await appendFile(TRAINING_FILE, line, "utf-8");

  // Update metadata
  const meta = await loadMetadata();
  meta.totalExamples++;
  meta.lastCollectedAt = example.timestamp;
  for (const tag of example.tags) {
    meta.tagCounts[tag] = (meta.tagCounts[tag] || 0) + 1;
  }
  await saveMetadata(meta);
}

/**
 * Collect a chat interaction automatically.
 * Call this after a successful AI response in the chat route.
 */
export async function collectChatInteraction(params: {
  systemPrompt: string;
  userMessage: string;
  assistantResponse: string;
  toolCalls?: Array<{
    name: string;
    arguments: Record<string, unknown>;
    result: string;
  }>;
  provider: string;
  tags?: string[];
}): Promise<void> {
  // Auto-detect domain tags from content
  const autoTags = detectTags(params.userMessage);
  const tags = [...new Set([...(params.tags || []), ...autoTags])];

  await collectExample({
    system: `system_prompt_v:${createHash("sha256").update(params.systemPrompt).digest("hex").slice(0, 12)}`,
    user: params.userMessage,
    assistant: params.assistantResponse,
    tools: params.toolCalls,
    timestamp: new Date().toISOString(),
    provider: params.provider,
    quality: "auto",
    tags,
  });
}

/** Detect domain tags from the user's message. */
function detectTags(message: string): string[] {
  const tags: string[] = [];
  const msg = message.toLowerCase();

  const tagPatterns: Array<[string, RegExp]> = [
    ["accounting", /account|journal|ledger|gl |chart of accounts/],
    ["invoicing", /invoice|debit note|credit note/],
    ["payments", /payment|receipt|remittance/],
    ["insurance", /policy|submission|principal|bsc|holdback|commission/],
    ["clients", /client|customer/],
    ["advisers", /adviser|advisor|agent/],
    ["reporting", /report|summary|dashboard|analytics/],
    ["code", /code|function|component|route|api|prisma|query/],
    ["sql", /sql|select|where|join|group by/],
  ];

  for (const [tag, pattern] of tagPatterns) {
    if (pattern.test(msg)) tags.push(tag);
  }

  return tags.length > 0 ? tags : ["general"];
}

// ── Query API ──────────────────────────────────────────────────

/** Get training collection metadata / stats. */
export async function getTrainingStats(): Promise<TrainingMetadata> {
  return loadMetadata();
}

/** Read all training examples (for export or review). */
export async function readAllExamples(): Promise<TrainingExample[]> {
  try {
    const raw = await readFile(TRAINING_FILE, "utf-8");
    return raw
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line) as TrainingExample);
  } catch {
    return [];
  }
}

/**
 * Export training data in Ollama-compatible format.
 * Returns JSONL with { "messages": [...] } format for fine-tuning.
 */
export async function exportForOllama(
  filter?: { tags?: string[]; quality?: string },
): Promise<string> {
  let examples = await readAllExamples();

  // Apply filters
  if (filter?.tags && filter.tags.length > 0) {
    examples = examples.filter((e) =>
      e.tags.some((t) => filter.tags!.includes(t)),
    );
  }
  if (filter?.quality) {
    examples = examples.filter((e) => e.quality === filter.quality);
  }

  // Convert to Ollama fine-tuning format
  const lines = examples.map((e) => {
    const messages: Array<{ role: string; content: string }> = [
      { role: "system", content: e.system },
      { role: "user", content: e.user },
      { role: "assistant", content: e.assistant },
    ];
    return JSON.stringify({ messages });
  });

  // Update export timestamp
  const meta = await loadMetadata();
  meta.lastExportedAt = new Date().toISOString();
  await saveMetadata(meta);

  return lines.join("\n") + "\n";
}

/** Get the size of the training file in bytes. */
export async function getTrainingFileSize(): Promise<number> {
  try {
    const s = await stat(TRAINING_FILE);
    return s.size;
  } catch {
    return 0;
  }
}

/** Clear all training data (use with caution). */
export async function clearTrainingData(): Promise<void> {
  await ensureDir();
  await writeFile(TRAINING_FILE, "", "utf-8");
  await saveMetadata({
    totalExamples: 0,
    lastCollectedAt: "",
    lastExportedAt: null,
    tagCounts: {},
  });
}

/**
 * Update the quality rating on the most recent example whose
 * user message matches. Rewrites the full JSONL to update in-place.
 * Returns true if an example was updated.
 */
export async function rateExample(
  userMessage: string,
  quality: "thumbs_up" | "thumbs_down",
): Promise<boolean> {
  const examples = await readAllExamples();

  // Find most recent matching example
  let found = false;
  for (let i = examples.length - 1; i >= 0; i--) {
    if (examples[i].user === userMessage) {
      examples[i].quality = quality;
      found = true;
      break;
    }
  }

  if (!found) return false;

  // Rewrite file
  await ensureDir();
  const lines = examples.map((e) => JSON.stringify(e)).join("\n") + "\n";
  await writeFile(TRAINING_FILE, lines, "utf-8");
  return true;
}
