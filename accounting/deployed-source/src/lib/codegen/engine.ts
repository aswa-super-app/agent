// ═══════════════════════════════════════════════════════════════
// Code Generation Engine
// Sends structured code-change requests to the AI router and
// parses the response into file-level edits for staging.
// ═══════════════════════════════════════════════════════════════

import { getRouter } from "@/lib/ai/router";
import type { AIMessage, AITool } from "@/lib/ai/types";

// ── Types ──────────────────────────────────────────────────────

/** A single file edit produced by the AI */
export interface FileEdit {
  /** Relative path from project root */
  filePath: string;
  /** "create" | "modify" | "delete" */
  action: "create" | "modify" | "delete";
  /** Full new content for create/modify */
  content?: string;
  /** Human-readable explanation of what changed */
  explanation: string;
}

/** Complete code generation result */
export interface CodeGenResult {
  edits: FileEdit[];
  summary: string;
  provider: string;
}

// ── Prompt ─────────────────────────────────────────────────────

const CODEGEN_SYSTEM_PROMPT = `You are ASWA Agent operating in **Code Generation Mode**. You produce precise, production-ready file edits for the ASWA Accounting Next.js application.

## Stack
- Next.js 16 (App Router), React 19, TypeScript 5
- Tailwind CSS 4, CSS custom properties (--color-*)
- Prisma 6 with PostgreSQL 16 (37 models, 25 enums)
- Session auth (HMAC-SHA256 cookies)

## Output Format
You MUST respond by calling the \`propose_edits\` tool with an array of file edits. Each edit specifies:
- \`filePath\`: relative path from project root (e.g. "src/app/api/example/route.ts")
- \`action\`: "create" for new files, "modify" for changes, "delete" for removal
- \`content\`: the FULL final file content (for create/modify)
- \`explanation\`: one-line description of the change

Also provide a \`summary\` describing the overall change.

## Rules
- Always produce complete file contents, never partial diffs.
- Follow existing code style: 2-space indent, double quotes for imports, semicolons.
- Use existing design tokens and CSS variables — never hardcode colors.
- Imports must use @/ alias for src/ paths.
- Every API route must check auth via requireAuth(request).
- Use Prisma for all database access via getOrCreatePrisma().
- Never include secrets or API keys in generated code.
`;

const CODEGEN_TOOL: AITool = {
  name: "propose_edits",
  description:
    "Propose one or more file edits to implement the requested change.",
  input_schema: {
    type: "object",
    properties: {
      summary: {
        type: "string",
        description: "One-paragraph summary of all changes",
      },
      edits: {
        type: "array",
        description: "Array of file edits",
        items: {
          type: "object",
          properties: {
            filePath: { type: "string" },
            action: {
              type: "string",
              enum: ["create", "modify", "delete"],
            },
            content: { type: "string" },
            explanation: { type: "string" },
          },
          required: ["filePath", "action", "explanation"],
        },
      },
    },
    required: ["summary", "edits"],
  },
};

// ── Engine ─────────────────────────────────────────────────────

/**
 * Generate code edits from a natural-language request.
 *
 * @param request  What the user wants changed
 * @param fileContexts  Map of filePath → current content (for modify)
 */
export async function generateCode(
  request: string,
  fileContexts?: Record<string, string>,
): Promise<CodeGenResult> {
  const router = getRouter();

  // Build user message with file context
  let userText = request;
  if (fileContexts && Object.keys(fileContexts).length > 0) {
    const contextBlock = Object.entries(fileContexts)
      .map(([path, content]) => `--- ${path} ---\n${content}`)
      .join("\n\n");
    userText = `${request}\n\n## Current File Contents\n${contextBlock}`;
  }

  const messages: AIMessage[] = [
    { role: "user", content: [{ type: "text", text: userText }] },
  ];

  // AI call — expect tool_use response with propose_edits
  const response = await router.chat({
    messages,
    systemPrompt: CODEGEN_SYSTEM_PROMPT,
    tools: [CODEGEN_TOOL],
    maxTokens: 8192,
    temperature: 0.2,
  });

  // Extract the propose_edits tool call
  const toolCall = response.content.find(
    (b) => b.type === "tool_use" && b.name === "propose_edits",
  );

  if (!toolCall?.input) {
    // Fallback: AI responded with text instead of tool call
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => b.text || "")
      .join("");
    return {
      edits: [],
      summary: text || "AI did not produce structured edits.",
      provider: response.provider,
    };
  }

  const input = toolCall.input as {
    summary?: string;
    edits?: Array<{
      filePath: string;
      action: "create" | "modify" | "delete";
      content?: string;
      explanation: string;
    }>;
  };

  return {
    edits: (input.edits || []).map((e) => ({
      filePath: e.filePath,
      action: e.action,
      content: e.content,
      explanation: e.explanation,
    })),
    summary: input.summary || "Changes generated.",
    provider: response.provider,
  };
}
