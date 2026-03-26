// ═══════════════════════════════════════════════════════════════
// ASWA Agent — AI Provider Abstraction Types
// Provider-agnostic interfaces for multi-LLM routing
// ═══════════════════════════════════════════════════════════════

/** Supported AI providers */
export type AIProvider = "claude" | "gemini" | "openai" | "ollama";

/** Role in conversation */
export type MessageRole = "user" | "assistant" | "system";

/** A single content block in a message */
export interface ContentBlock {
  type: "text" | "tool_use" | "tool_result";
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: string;
}

/** A message in conversation history */
export interface AIMessage {
  role: MessageRole;
  content: ContentBlock[];
}

/** Tool parameter schema (JSON Schema subset) */
export interface ToolParameterSchema {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
}

/** A tool declaration the model can call */
export interface AITool {
  name: string;
  description: string;
  input_schema: ToolParameterSchema;
}

/** What the model wants to do after generating a response */
export type StopReason = "end_turn" | "tool_use" | "max_tokens" | "error";

/** A single response from a provider (before tool execution) */
export interface AIResponse {
  content: ContentBlock[];
  stopReason: StopReason;
  usage?: { inputTokens: number; outputTokens: number };
  model?: string;
  provider: AIProvider;
}

/** Configuration for a single provider */
export interface ProviderConfig {
  provider: AIProvider;
  apiKey?: string;
  endpoint?: string;
  model?: string;
  enabled: boolean;
  /** Priority for routing (lower = higher priority) */
  priority: number;
  /** Max consecutive failures before circuit opens */
  maxFailures?: number;
  /** How long to wait before retrying a failed provider (ms) */
  cooldownMs?: number;
}

/** Request sent to a provider */
export interface AIRequest {
  messages: AIMessage[];
  systemPrompt: string;
  tools?: AITool[];
  maxTokens?: number;
  temperature?: number;
}

/** Provider adapter interface — each provider implements this */
export interface AIProviderAdapter {
  readonly name: AIProvider;

  /** Test if this provider is configured and reachable */
  isAvailable(): boolean;

  /** Send a request and get a response */
  chat(request: AIRequest): Promise<AIResponse>;
}

/** Circuit breaker state for a single provider */
export interface CircuitState {
  provider: AIProvider;
  failures: number;
  lastFailure: number;
  isOpen: boolean;
}

/** Router configuration */
export interface RouterConfig {
  providers: ProviderConfig[];
  /** Default max failures before circuit opens */
  defaultMaxFailures: number;
  /** Default cooldown in ms before retrying a tripped provider */
  defaultCooldownMs: number;
}
