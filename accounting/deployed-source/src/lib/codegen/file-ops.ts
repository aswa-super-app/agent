// ═══════════════════════════════════════════════════════════════
// Secure File Operations for Self-Coding
// Reads/writes project files with strict path sandboxing.
// All operations are confined to the project root directory.
// ═══════════════════════════════════════════════════════════════

import { readFile, writeFile, mkdir, unlink, stat, realpath } from "fs/promises";
import { resolve, relative, dirname } from "path";

// ── Safety ─────────────────────────────────────────────────────

/**
 * Resolve the project root.
 * In deployed mode: process.cwd() is the app root.
 * The CODEGEN_PROJECT_ROOT env var overrides for dev/testing.
 */
function getProjectRoot(): string {
  return process.env.CODEGEN_PROJECT_ROOT || process.cwd();
}

/**
 * Resolve a relative file path to an absolute path, ensuring
 * it stays within the project root. Throws on escape attempts.
 */
export function safePath(relativePath: string): string {
  const root = getProjectRoot();
  const absolute = resolve(root, relativePath);
  const rel = relative(root, absolute);

  // Block path traversal and absolute paths
  if (rel.startsWith("..") || resolve(rel) === rel) {
    throw new Error(`Path escape blocked: ${relativePath}`);
  }

  // Block sensitive paths anywhere in the path (not just first segment)
  const blocked = [".env", ".env.local", ".env.production", "node_modules", ".git"];
  const segments = rel.split(/[/\\]/);
  for (const seg of segments) {
    if (blocked.includes(seg)) {
      throw new Error(`Access to ${seg} is blocked`);
    }
  }

  return absolute;
}

/**
 * Resolve path with symlink check — ensures the real path stays within project root.
 * Use this for write operations where symlink attacks are a concern.
 */
export async function safeRealPath(relativePath: string): Promise<string> {
  const abs = safePath(relativePath);
  const root = getProjectRoot();
  try {
    const real = await realpath(abs);
    const realRel = relative(root, real);
    if (realRel.startsWith("..") || resolve(realRel) === realRel) {
      throw new Error(`Symlink escape blocked: ${relativePath} -> ${real}`);
    }
    return real;
  } catch (err) {
    // File doesn't exist yet — the parent must resolve within root
    const parentAbs = dirname(abs);
    try {
      const realParent = await realpath(parentAbs);
      const parentRel = relative(root, realParent);
      if (parentRel.startsWith("..") || resolve(parentRel) === parentRel) {
        throw new Error(`Symlink escape blocked in parent: ${relativePath}`);
      }
    } catch {
      // Parent doesn't exist — will be created inside root, safe
    }
    return abs;
  }
}

// ── Operations ─────────────────────────────────────────────────

/** Read a project file. Returns null if it doesn't exist. */
export async function readProjectFile(
  relativePath: string,
): Promise<string | null> {
  const abs = safePath(relativePath);
  try {
    return await readFile(abs, "utf-8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

/** Write a file, creating parent directories as needed. */
export async function writeProjectFile(
  relativePath: string,
  content: string,
): Promise<void> {
  const abs = await safeRealPath(relativePath);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, content, "utf-8");
}

/** Delete a file. Returns false if it didn't exist. */
export async function deleteProjectFile(
  relativePath: string,
): Promise<boolean> {
  const abs = safePath(relativePath);
  try {
    await unlink(abs);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw err;
  }
}

/** Check if a file exists. */
export async function fileExists(relativePath: string): Promise<boolean> {
  const abs = safePath(relativePath);
  try {
    const s = await stat(abs);
    return s.isFile();
  } catch {
    return false;
  }
}

/** Read multiple file paths into a map (skips missing files). */
export async function readProjectFiles(
  paths: string[],
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const p of paths) {
    const content = await readProjectFile(p);
    if (content !== null) result[p] = content;
  }
  return result;
}
