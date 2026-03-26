// ═══════════════════════════════════════════════════════════════
// Ollama Provider Adapter (Local inference server)
// ═══════════════════════════════════════════════════════════════

import type {
  AIProviderAdapter,
  AIRequest,
  AIResponse,
  AITool,
  ContentBlock,
} from "@/lib/ai/types";

export class OllamaProvider implements AIProviderAdapter {
  readonly name = "ollama" as const;
  private endpoint: string;
  private model: string;

  constructor(opts?: { endpoint?: string; model?: string }) {
    this.endpoint =
      opts?.endpoint ||
      process.env.OLLAMA_ENDPOINT ||
      "http://localhost:11434";
    this.model =
      opts?.model || process.env.OLLAMA_MODEL || "llama3.1:8b";
  }

  isAvailable(): boolean {
    // Ollama is available if endpoint is configured —
    // actual connectivity is checked at call time
    return this.endpoint.length > 0;
  }

  async chat(request: AIRequest): Promise<AIResponse> {
    // Build Ollama-format messages
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const messages: any[] = [];

    if (request.systemPrompt) {
      messages.push({ role: "system", content: request.systemPrompt });
    }

    for (const msg of request.messages) {
      if (msg.role === "assistant") {
        const toolCalls = msg.content.filter((b) => b.type === "tool_use");
        const textContent = msg.content
          .filter((b) => b.type === "text")
          .map((b) => b.text)
          .join("");

        if (toolCalls.length > 0) {
          messages.push({
            role: "assistant",
            content: textContent || "",
            tool_calls: toolCalls.map((tc) => ({
              function: {
                name: tc.name || "",
                arguments: tc.input || {},
              },
            })),
          });
        } else {
          messages.push({ role: "assistant", content: textContent });
        }
      } else if (msg.role === "user") {
        const toolResults = msg.content.filter(
          (b) => b.type === "tool_result"
        );
        if (toolResults.length > 0) {
          for (const tr of toolResults) {
            messages.push({
              role: "tool",
              content:
                typeof tr.content === "string"
                  ? tr.content
                  : JSON.stringify(tr.content),
            });
          }
        } else {
          const text = msg.content.map((b) => b.text || "").join("");
          messages.push({ role: "user", content: text });
        }
      }
    }

    // Convert tools to Ollama format (OpenAI-compatible)
    const tools = request.tools?.length
      ? request.tools.map(toOllamaTool)
      : undefined;

    const body: Record<string, unknown> = {
      model: this.model,
      messages,
      stream: false,
      options: {
        num_predict: request.maxTokens ?? 4096,
        temperature: request.temperature ?? 0.3,
      },
    };
    if (tools) body.tools = tools;

    const url = `${this.endpoint.replace(/\/$/, "")}/api/chat`;

    // Short timeout — if local Ollama isn't running, fail fast
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timeout);
      throw new Error(
        `Ollama unreachable at ${this.endpoint}: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Ollama API ${res.status}: ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    const message = data.message;
    if (!message) throw new Error("Ollama returned no message");

    const blocks: ContentBlock[] = [];
    let hasToolUse = false;

    if (message.content) {
      blocks.push({ type: "text", text: message.content });
    }

    if (message.tool_calls?.length) {
      hasToolUse = true;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const tc of message.tool_calls as any[]) {
        blocks.push({
          type: "tool_use",
          id: `ollama-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: tc.function?.name || "",
          input: tc.function?.arguments || {},
        });
      }
    }

    return {
      content: blocks,
      stopReason: hasToolUse ? "tool_use" : "end_turn",
      usage: data.prompt_eval_count
        ? {
            inputTokens: data.prompt_eval_count || 0,
            outputTokens: data.eval_count || 0,
          }
        : undefined,
      model: this.model,
      provider: "ollama",
    };
  }
}

function toOllamaTool(tool: AITool) {
  return {
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.input_schema,
    },
  };
}
