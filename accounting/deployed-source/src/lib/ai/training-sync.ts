// ═══════════════════════════════════════════════════════════════
// GCP Training Data Sync
// Upload/download training data to Google Cloud Storage for
// backup, sharing across environments, and versioning.
// Uses @google-cloud/storage (already in package.json).
// ═══════════════════════════════════════════════════════════════

import { Storage } from "@google-cloud/storage";
import { readFile, writeFile, mkdir } from "fs/promises";
import { join, basename } from "path";

// ── Config ─────────────────────────────────────────────────────

const GCS_BUCKET = process.env.TRAINING_GCS_BUCKET || "aswa-training-data";
const GCS_PREFIX = process.env.TRAINING_GCS_PREFIX || "training/";
const TRAINING_DIR = join(process.cwd(), ".training");

// ── Types ──────────────────────────────────────────────────────

export interface SyncResult {
  success: boolean;
  message: string;
  filesUploaded?: string[];
  filesDownloaded?: string[];
  bytesTransferred?: number;
}

export interface TrainingVersion {
  name: string;
  size: number;
  updated: string;
}

// ── Storage Client ─────────────────────────────────────────────

let storageClient: Storage | null = null;

function getStorage(): Storage {
  if (!storageClient) {
    // Uses Application Default Credentials or GOOGLE_APPLICATION_CREDENTIALS env
    storageClient = new Storage();
  }
  return storageClient;
}

function isGCSConfigured(): boolean {
  // Check if credentials are available
  return !!(
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCP_PROJECT
  );
}

// ── Upload Operations ──────────────────────────────────────────

/**
 * Upload the current training data file to GCS.
 * Creates a timestamped version and updates the "latest" copy.
 */
export async function uploadTrainingData(): Promise<SyncResult> {
  if (!isGCSConfigured()) {
    return {
      success: false,
      message: "GCP credentials not configured. Set GOOGLE_APPLICATION_CREDENTIALS.",
    };
  }

  const storage = getStorage();
  const bucket = storage.bucket(GCS_BUCKET);
  const localPath = join(TRAINING_DIR, "examples.jsonl");

  try {
    const content = await readFile(localPath, "utf-8");
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const versionedName = `${GCS_PREFIX}examples-${timestamp}.jsonl`;
    const latestName = `${GCS_PREFIX}examples-latest.jsonl`;

    // Upload versioned copy
    await bucket.file(versionedName).save(content, {
      contentType: "application/jsonl",
      metadata: {
        uploadedAt: new Date().toISOString(),
        source: "aswa-training-sync",
      },
    });

    // Upload/overwrite latest copy
    await bucket.file(latestName).save(content, {
      contentType: "application/jsonl",
    });

    // Also upload metadata
    const metaPath = join(TRAINING_DIR, "metadata.json");
    try {
      const metaContent = await readFile(metaPath, "utf-8");
      await bucket.file(`${GCS_PREFIX}metadata.json`).save(metaContent, {
        contentType: "application/json",
      });
    } catch {
      // metadata.json may not exist yet
    }

    return {
      success: true,
      message: `Training data uploaded to gs://${GCS_BUCKET}/${versionedName}`,
      filesUploaded: [versionedName, latestName],
      bytesTransferred: Buffer.byteLength(content, "utf-8"),
    };
  } catch (err) {
    return {
      success: false,
      message: `Upload failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Download the latest training data from GCS.
 * Merges with local data or replaces it based on the mode.
 */
export async function downloadTrainingData(
  mode: "replace" | "merge" = "merge",
): Promise<SyncResult> {
  if (!isGCSConfigured()) {
    return {
      success: false,
      message: "GCP credentials not configured. Set GOOGLE_APPLICATION_CREDENTIALS.",
    };
  }

  const storage = getStorage();
  const bucket = storage.bucket(GCS_BUCKET);
  const latestName = `${GCS_PREFIX}examples-latest.jsonl`;
  const localPath = join(TRAINING_DIR, "examples.jsonl");

  try {
    const [content] = await bucket.file(latestName).download();
    const remoteData = content.toString("utf-8");

    await mkdir(TRAINING_DIR, { recursive: true });

    if (mode === "replace") {
      await writeFile(localPath, remoteData, "utf-8");
    } else {
      // Merge: append remote lines not already present locally
      let localData = "";
      try {
        localData = await readFile(localPath, "utf-8");
      } catch {
        // File doesn't exist yet
      }

      const localLines = new Set(
        localData.split("\n").filter((l) => l.trim()),
      );
      const remoteLines = remoteData.split("\n").filter((l) => l.trim());
      const newLines = remoteLines.filter((l) => !localLines.has(l));

      if (newLines.length > 0) {
        const appendData = newLines.join("\n") + "\n";
        await writeFile(
          localPath,
          localData + (localData.endsWith("\n") ? "" : "\n") + appendData,
          "utf-8",
        );
      }
    }

    return {
      success: true,
      message: `Training data downloaded from gs://${GCS_BUCKET}/${latestName} (${mode} mode)`,
      filesDownloaded: [latestName],
      bytesTransferred: Buffer.byteLength(remoteData, "utf-8"),
    };
  } catch (err) {
    return {
      success: false,
      message: `Download failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

// ── Version Management ─────────────────────────────────────────

/** List all training data versions in GCS. */
export async function listTrainingVersions(): Promise<TrainingVersion[]> {
  if (!isGCSConfigured()) return [];

  const storage = getStorage();
  const bucket = storage.bucket(GCS_BUCKET);

  try {
    const [files] = await bucket.getFiles({ prefix: GCS_PREFIX });
    return files
      .filter((f) => f.name.endsWith(".jsonl"))
      .map((f) => ({
        name: basename(f.name),
        size: Number(f.metadata.size || 0),
        updated: String(f.metadata.updated || ""),
      }));
  } catch {
    return [];
  }
}

/** Check if GCS sync is configured and accessible. */
export async function checkGCSHealth(): Promise<{
  configured: boolean;
  accessible: boolean;
  bucket: string;
}> {
  const configured = isGCSConfigured();
  if (!configured) {
    return { configured: false, accessible: false, bucket: GCS_BUCKET };
  }

  try {
    const storage = getStorage();
    const [exists] = await storage.bucket(GCS_BUCKET).exists();
    return { configured: true, accessible: exists, bucket: GCS_BUCKET };
  } catch {
    return { configured: true, accessible: false, bucket: GCS_BUCKET };
  }
}
