// ═══════════════════════════════════════════════════════════════
// Claude Provider Adapter (Anthropic Messages API)
// ═══════════════════════════════════════════════════════════════

import type {
  AIProviderAdapter,
  AIRequest,
  AIResponse,
  ContentBlock,
  StopReason,
} from "@/lib/ai/types";

const ANTHROPIC_ENDPOINT = "https://api.anthropic.com/v1/messages";

export class ClaudeProvider implements AIProviderAdapter {
  readonly name = "claude" as const;
  private apiKey: string;
  private model: string;
  private endpoint: string;

  constructor(opts?: { apiKey?: string; model?: string; endpoint?: string }) {
    this.apiKey = opts?.apiKey || process.env.ANTHROPIC_API_KEY || "";
    this.model = opts?.model || process.env.CLAUDE_MODEL || "claude-sonnet-4-20250514";
    this.endpoint = opts?.endpoint || ANTHROPIC_ENDPOINT;
  }

  isAvailable(): boolean {
    return this.apiKey.length > 0;
  }

  async chat(request: AIRequest): Promise<AIResponse> {
    if (!this.apiKey) throw new Error("ANTHROPIC_API_KEY not configured");

    // Claude uses tools in the native format already
    const tools = request.tools?.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.input_schema,
    }));

    const body: Record<string, unknown> = {
      model: this.model,
      max_tokens: request.maxTokens ?? 4096,
      system: request.systemPrompt,
      messages: request.messages.filter((m) => m.role !== "system"),
      temperature: request.temperature ?? 0.3,
    };
    if (tools && tools.length > 0) body.tools = tools;

    const res = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Claude API ${res.status}: ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    const blocks: ContentBlock[] = (data.content || []).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (b: any) => ({
        type: b.type,
        text: b.text,
        id: b.id,
        name: b.name,
        input: b.input,
        tool_use_id: b.tool_use_id,
        content: b.content,
      })
    );

    const stopMap: Record<string, StopReason> = {
      end_turn: "end_turn",
      tool_use: "tool_use",
      max_tokens: "max_tokens",
    };

    return {
      content: blocks,
      stopReason: stopMap[data.stop_reason] || "end_turn",
      usage: data.usage
        ? {
            inputTokens: data.usage.input_tokens,
            outputTokens: data.usage.output_tokens,
          }
        : undefined,
      model: data.model,
      provider: "claude",
    };
  }
}
