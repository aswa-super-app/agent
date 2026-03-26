// ═══════════════════════════════════════════════════════════════
// Gemini Provider Adapter (Google Generative AI REST API)
// ═══════════════════════════════════════════════════════════════

import type {
  AIProviderAdapter,
  AIRequest,
  AIResponse,
  AITool,
  ContentBlock,
} from "@/lib/ai/types";

export class GeminiProvider implements AIProviderAdapter {
  readonly name = "gemini" as const;
  private apiKey: string;
  private model: string;

  constructor(opts?: { apiKey?: string; model?: string }) {
    this.apiKey = opts?.apiKey || process.env.GEMINI_API_KEY || "";
    this.model = opts?.model || process.env.GEMINI_MODEL || "gemini-2.5-flash";
  }

  isAvailable(): boolean {
    return this.apiKey.length > 0;
  }

  async chat(request: AIRequest): Promise<AIResponse> {
    if (!this.apiKey) throw new Error("GEMINI_API_KEY not configured");

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`;

    // Convert unified messages to Gemini format
    const contents = request.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: m.content.map((b) => {
          if (b.type === "text") return { text: b.text || "" };
          if (b.type === "tool_use")
            return {
              functionCall: { name: b.name, args: b.input || {} },
            };
          if (b.type === "tool_result")
            return {
              functionResponse: {
                name: b.tool_use_id || "",
                response: { result: b.content || "" },
              },
            };
          return { text: b.text || "" };
        }),
      }));

    // Convert tools to Gemini function declarations
    const tools = request.tools?.length
      ? [{ functionDeclarations: request.tools.map(toGeminiFunction) }]
      : undefined;

    const body: Record<string, unknown> = {
      contents,
      generationConfig: {
        maxOutputTokens: request.maxTokens ?? 4096,
        temperature: request.temperature ?? 0.3,
      },
    };
    if (request.systemPrompt) {
      body.systemInstruction = { parts: [{ text: request.systemPrompt }] };
    }
    if (tools) body.tools = tools;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": this.apiKey,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    const candidate = data.candidates?.[0];
    if (!candidate) throw new Error("Gemini returned no candidates");

    const parts = candidate.content?.parts || [];
    const blocks: ContentBlock[] = [];
    let hasToolUse = false;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const part of parts as any[]) {
      if (part.text) {
        blocks.push({ type: "text", text: part.text });
      } else if (part.functionCall) {
        hasToolUse = true;
        blocks.push({
          type: "tool_use",
          id: `gemini-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: part.functionCall.name,
          input: part.functionCall.args || {},
        });
      }
    }

    return {
      content: blocks,
      stopReason: hasToolUse ? "tool_use" : "end_turn",
      usage: data.usageMetadata
        ? {
            inputTokens: data.usageMetadata.promptTokenCount || 0,
            outputTokens: data.usageMetadata.candidatesTokenCount || 0,
          }
        : undefined,
      model: this.model,
      provider: "gemini",
    };
  }
}

function toGeminiFunction(tool: AITool) {
  return {
    name: tool.name,
    description: tool.description,
    parameters: tool.input_schema,
  };
}
