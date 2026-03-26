// ═══════════════════════════════════════════════════════════════
// OpenAI Provider Adapter (Chat Completions API)
// ═══════════════════════════════════════════════════════════════

import type {
  AIProviderAdapter,
  AIRequest,
  AIResponse,
  AITool,
  ContentBlock,
} from "@/lib/ai/types";

export class OpenAIProvider implements AIProviderAdapter {
  readonly name = "openai" as const;
  private apiKey: string;
  private model: string;

  constructor(opts?: { apiKey?: string; model?: string }) {
    this.apiKey = opts?.apiKey || process.env.OPENAI_API_KEY || "";
    this.model = opts?.model || process.env.OPENAI_MODEL || "gpt-4o";
  }

  isAvailable(): boolean {
    return this.apiKey.length > 0;
  }

  async chat(request: AIRequest): Promise<AIResponse> {
    if (!this.apiKey) throw new Error("OPENAI_API_KEY not configured");

    // Build OpenAI-format messages
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const messages: any[] = [];

    if (request.systemPrompt) {
      messages.push({ role: "system", content: request.systemPrompt });
    }

    for (const msg of request.messages) {
      if (msg.role === "assistant") {
        // Check for tool_use blocks
        const toolCalls = msg.content.filter((b) => b.type === "tool_use");
        const textBlocks = msg.content.filter((b) => b.type === "text");
        const textContent = textBlocks.map((b) => b.text).join("");

        if (toolCalls.length > 0) {
          messages.push({
            role: "assistant",
            content: textContent || null,
            tool_calls: toolCalls.map((tc) => ({
              id: tc.id || "",
              type: "function",
              function: {
                name: tc.name || "",
                arguments: JSON.stringify(tc.input || {}),
              },
            })),
          });
        } else {
          messages.push({ role: "assistant", content: textContent });
        }
      } else if (msg.role === "user") {
        // Check for tool_result blocks
        const toolResults = msg.content.filter(
          (b) => b.type === "tool_result"
        );
        if (toolResults.length > 0) {
          for (const tr of toolResults) {
            messages.push({
              role: "tool",
              tool_call_id: tr.tool_use_id || "",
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

    // Convert tools to OpenAI format
    const tools = request.tools?.length
      ? request.tools.map(toOpenAITool)
      : undefined;

    const body: Record<string, unknown> = {
      model: this.model,
      messages,
      max_tokens: request.maxTokens ?? 4096,
      temperature: request.temperature ?? 0.3,
    };
    if (tools) body.tools = tools;

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OpenAI API ${res.status}: ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    const choice = data.choices?.[0];
    if (!choice) throw new Error("OpenAI returned no choices");

    const blocks: ContentBlock[] = [];
    let hasToolUse = false;

    if (choice.message.content) {
      blocks.push({ type: "text", text: choice.message.content });
    }

    if (choice.message.tool_calls) {
      hasToolUse = true;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const tc of choice.message.tool_calls as any[]) {
        blocks.push({
          type: "tool_use",
          id: tc.id,
          name: tc.function.name,
          input: JSON.parse(tc.function.arguments || "{}"),
        });
      }
    }

    const finishReason = choice.finish_reason;

    return {
      content: blocks,
      stopReason: hasToolUse
        ? "tool_use"
        : finishReason === "length"
          ? "max_tokens"
          : "end_turn",
      usage: data.usage
        ? {
            inputTokens: data.usage.prompt_tokens || 0,
            outputTokens: data.usage.completion_tokens || 0,
          }
        : undefined,
      model: this.model,
      provider: "openai",
    };
  }
}

function toOpenAITool(tool: AITool) {
  return {
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.input_schema,
    },
  };
}
