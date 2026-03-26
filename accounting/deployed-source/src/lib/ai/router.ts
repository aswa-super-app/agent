// ═══════════════════════════════════════════════════════════════
// AI Router with Circuit Breaker
// Priority-based provider routing with automatic failover
// ═══════════════════════════════════════════════════════════════

import type {
  AIProvider,
  AIProviderAdapter,
  AIRequest,
  AIResponse,
  CircuitState,
  ProviderConfig,
  RouterConfig,
} from "@/lib/ai/types";
import { ClaudeProvider } from "@/lib/ai/provider-claude";
import { GeminiProvider } from "@/lib/ai/provider-gemini";
import { OpenAIProvider } from "@/lib/ai/provider-openai";
import { OllamaProvider } from "@/lib/ai/provider-ollama";

// ── Factory ──────────────────────────────────────────────────

function createAdapter(cfg: ProviderConfig): AIProviderAdapter | null {
  switch (cfg.provider) {
    case "claude":
      return new ClaudeProvider({ apiKey: cfg.apiKey, model: cfg.model });
    case "gemini":
      return new GeminiProvider({ apiKey: cfg.apiKey, model: cfg.model });
    case "openai":
      return new OpenAIProvider({ apiKey: cfg.apiKey, model: cfg.model });
    case "ollama":
      return new OllamaProvider({ endpoint: cfg.endpoint, model: cfg.model });
    default:
      return null;
  }
}

// ── Config from env ──────────────────────────────────────────

function loadConfigFromEnv(): RouterConfig {
  const providers: ProviderConfig[] = [];

  // Claude (always priority 1 — existing primary)
  if (process.env.ANTHROPIC_API_KEY) {
    providers.push({
      provider: "claude",
      apiKey: process.env.ANTHROPIC_API_KEY,
      model: process.env.CLAUDE_MODEL,
      enabled: true,
      priority: 1,
    });
  }

  // Gemini (priority 2)
  if (process.env.GEMINI_API_KEY) {
    providers.push({
      provider: "gemini",
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL,
      enabled: true,
      priority: 2,
    });
  }

  // OpenAI (priority 3)
  if (process.env.OPENAI_API_KEY) {
    providers.push({
      provider: "openai",
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL,
      enabled: true,
      priority: 3,
    });
  }

  // Ollama (priority 4 — local fallback)
  if (process.env.OLLAMA_ENDPOINT || process.env.OLLAMA_MODEL) {
    providers.push({
      provider: "ollama",
      endpoint: process.env.OLLAMA_ENDPOINT,
      model: process.env.OLLAMA_MODEL,
      enabled: true,
      priority: 4,
    });
  }

  return {
    providers: providers.sort((a, b) => a.priority - b.priority),
    defaultMaxFailures: Number(process.env.AI_MAX_FAILURES) || 3,
    defaultCooldownMs: Number(process.env.AI_COOLDOWN_MS) || 60_000,
  };
}

// ── Router class ─────────────────────────────────────────────

export class AIRouter {
  private adapters: Map<AIProvider, AIProviderAdapter> = new Map();
  private circuits: Map<AIProvider, CircuitState> = new Map();
  private config: RouterConfig;

  constructor(config?: RouterConfig) {
    this.config = config || loadConfigFromEnv();
    this.init();
  }

  private init() {
    for (const cfg of this.config.providers) {
      if (!cfg.enabled) continue;
      const adapter = createAdapter(cfg);
      if (adapter && adapter.isAvailable()) {
        this.adapters.set(cfg.provider, adapter);
        this.circuits.set(cfg.provider, {
          provider: cfg.provider,
          failures: 0,
          lastFailure: 0,
          isOpen: false,
        });
      }
    }
  }

  /** Get ordered list of healthy providers */
  private getHealthyProviders(): AIProvider[] {
    const now = Date.now();
    const healthy: AIProvider[] = [];

    for (const cfg of this.config.providers) {
      if (!cfg.enabled || !this.adapters.has(cfg.provider)) continue;

      const circuit = this.circuits.get(cfg.provider);
      if (!circuit) continue;

      if (circuit.isOpen) {
        const cooldown =
          cfg.cooldownMs ?? this.config.defaultCooldownMs;
        if (now - circuit.lastFailure > cooldown) {
          // Half-open: allow one retry
          circuit.isOpen = false;
        } else {
          continue; // Still cooling down
        }
      }

      healthy.push(cfg.provider);
    }

    return healthy;
  }

  /** Record a provider failure */
  private recordFailure(provider: AIProvider) {
    const circuit = this.circuits.get(provider);
    if (!circuit) return;

    circuit.failures += 1;
    circuit.lastFailure = Date.now();

    const cfg = this.config.providers.find((p) => p.provider === provider);
    const maxFailures =
      cfg?.maxFailures ?? this.config.defaultMaxFailures;

    if (circuit.failures >= maxFailures) {
      circuit.isOpen = true;
    }
  }

  /** Record a provider success (resets circuit) */
  private recordSuccess(provider: AIProvider) {
    const circuit = this.circuits.get(provider);
    if (!circuit) return;
    circuit.failures = 0;
    circuit.isOpen = false;
  }

  /** Route a request through healthy providers in priority order */
  async chat(request: AIRequest): Promise<AIResponse> {
    const healthy = this.getHealthyProviders();

    if (healthy.length === 0) {
      throw new Error(
        "No AI providers available — all circuits are open or unconfigured"
      );
    }

    const errors: string[] = [];

    for (const provider of healthy) {
      const adapter = this.adapters.get(provider)!;
      try {
        const response = await adapter.chat(request);
        this.recordSuccess(provider);
        return response;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${provider}: ${msg}`);
        this.recordFailure(provider);
        // Continue to next provider
      }
    }

    throw new Error(
      `All AI providers failed:\n${errors.join("\n")}`
    );
  }

  /** Get current status of all providers */
  getStatus(): Array<{
    provider: AIProvider;
    available: boolean;
    circuitOpen: boolean;
    failures: number;
  }> {
    return this.config.providers.map((cfg) => {
      const circuit = this.circuits.get(cfg.provider);
      return {
        provider: cfg.provider,
        available: this.adapters.has(cfg.provider),
        circuitOpen: circuit?.isOpen ?? false,
        failures: circuit?.failures ?? 0,
      };
    });
  }
}

// ── Singleton ────────────────────────────────────────────────

let _router: AIRouter | null = null;

export function getRouter(): AIRouter {
  if (!_router) _router = new AIRouter();
  return _router;
}
