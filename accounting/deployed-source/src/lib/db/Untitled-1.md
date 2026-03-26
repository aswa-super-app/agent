## Phase 1: Foundation Layer (all three can run in parallel)

### 1A — UI Visibility & Accessible Color System
*Addresses: Requirement 1 — Improve font color visibility*

1. **Create src/lib/design-tokens.ts** — centralized color palette with semantic roles (`text-primary`, `text-secondary`, `text-muted`, `surface`, `border`, `accent`, `danger`, `warning`, `success`, `info`) each with light/dark variants, all meeting **WCAG AA 4.5:1 contrast ratio**
2. **Update src/app/globals.css** — define CSS custom properties from tokens; wire `prefers-color-scheme` media query to swap values; currently has partial dark mode vars at root but no component-level support
3. **Add dark mode toggle to header** — persist preference in `localStorage` + cookie for SSR hydration
4. **Audit all ~38 page files** — replace hardcoded `gray-500`/`gray-400` text (currently widespread low-contrast) with semantic token classes
5. **Update all src/components/ui/** — `status-badge`, `kpi-card`, `data-table`, `filter-bar`, `form-field`, `skeleton` to use token-based colors
6. **Update sidebar** in src/app/dashboard/layout.tsx — consistent token colors for nav items, active states, section headers

---

### 1B — Multi-Provider AI Abstraction Layer
*Addresses: Requirement 5 — AI fallback (Claude/Gemini/OpenAI) + foundation for all AI features*

Currently src/app/api/chat/route.ts (~577 lines) calls Anthropic directly via raw HTTP with 8 tool definitions and a 5-step tool loop. This gets refactored into:

1. **Create `src/lib/ai/types.ts`** — provider-agnostic interfaces: `AIProvider`, `AIMessage`, `AITool`, `AIToolCall`, `AIToolResult`, `AIResponse`, `AIStreamChunk`
2. **Create `src/lib/ai/provider-claude.ts`** — wrap current Anthropic HTTP calls into the `AIProvider` interface; preserve tool_use loop and all 8 existing tools
3. **Create `src/lib/ai/provider-gemini.ts`** — same interface via Google Generative AI API; map tool schemas to Gemini `function_calling` format
4. **Create `src/lib/ai/provider-openai.ts`** — same interface via OpenAI API; map tool schemas to OpenAI `function_calling` format
5. **Create `src/lib/ai/provider-ollama.ts`** — same interface for local Ollama (`http://localhost:11434/api/chat`); map tool schemas to Ollama tool format
6. **Create `src/lib/ai/router.ts`** — provider selection: try primary → on failure try next in chain; **circuit breaker** (3 failures → skip provider for 60s); configurable via `AI_PROVIDER_CHAIN=claude,gemini,openai,ollama`
7. **Extract `src/lib/ai/tools.ts`** — move all tool definitions and `executeTool()` out of route.ts into shared module (currently embedded in route.ts lines ~89–242)
8. **Refactor route.ts** — replace direct Anthropic fetch with `router.callWithTools()`; add **streaming via ReadableStream** (currently no streaming — waits for full response)
9. **Create `GET /api/ai/health`** — returns availability status of each configured provider
10. **New env vars**: `GEMINI_API_KEY`, `OPENAI_API_KEY`, `OLLAMA_BASE_URL`, `AI_PROVIDER_CHAIN`, `AI_FALLBACK_ENABLED`

---

### 1C — Database Fallback: Local PostgreSQL Mirror
*Addresses: Requirement 8 — Database fallback on GCP disconnection*

Currently uses single `PrismaClient` singleton in src/lib/prisma.ts connecting to Cloud SQL via auth proxy. Startup script in scripts/startup.sh already has 15-retry logic for DB readiness.

1. **Create `src/lib/db/connection-manager.ts`** — dual `PrismaClient` instances (cloud + local); health probe every 30s; state machine: `CLOUD_PRIMARY → DEGRADED → LOCAL_PRIMARY → SYNCING → CLOUD_PRIMARY`
2. **Create `src/lib/db/sync-engine.ts`** — bidirectional sync: track mutations during offline in `_sync_journal` table (table, id, operation, payload, timestamp); on reconnect replay journal against cloud DB with **conflict resolution** (last-write-wins with manual review flag for financial records)
3. **Create `src/lib/db/health-monitor.ts`** — Cloud SQL connectivity checker (TCP + query probe); emits events: `connected`, `degraded`, `disconnected`, `reconnected`
4. **Add `_sync_journal` + `_sync_state` tables** to prisma/schema.prisma — sync tracking infrastructure (52 models currently)
5. **Modify src/lib/prisma.ts** — replace singleton with connection-manager that returns whichever `PrismaClient` is active
6. **Create `scripts/setup-local-pg.sh`** — initialize local PostgreSQL with same schema + seed data
7. **Create `GET /api/system/sync-status`** — returns current DB mode, journal size, last sync timestamp
8. **Sync indicator in header** — small icon showing cloud/local/syncing state
9. **New env vars**: `LOCAL_DATABASE_URL`, `DB_FALLBACK_ENABLED`, `DB_HEALTH_INTERVAL_MS`

---

## Phase 2: Core AI Layer (*depends on 1B for provider, 1A for styling*)

### 2A — Minimizable Chat Bubble
*Addresses: Requirement 2 — Chat bubble at bottom-right corner*

Currently chat is a full page at src/app/dashboard/chat/page.tsx (~370 lines) with `renderText()`, `renderTable()`, `CopyButton`, quick commands. Needs extraction into persistent bubble.

1. **Create `src/components/chat/chat-bubble.tsx`** — floating button (bottom-right, `fixed`, `z-50`) with ASWA icon, unread message badge, expand/collapse on click
2. **Create `src/components/chat/chat-panel.tsx`** — expanded panel (400×500px desktop, full-width mobile); **reuse extracted rendering logic** from current `chat/page.tsx`; minimize/maximize/close controls; resizable with drag handle
3. **Create `src/components/chat/chat-provider.tsx`** — React context at layout level so **chat state persists across page navigation** (messages, loading, input state)
4. **Create `src/hooks/use-chat.ts`** — manages message state, send/receive, **streaming support** (via `ReadableStream`), conversation history, auto-greet
5. **Mount in src/app/dashboard/layout.tsx** — `ChatProvider` + `ChatBubble` renders on all dashboard pages
6. **Update `/api/chat` for streaming** — return `text/event-stream` SSE chunks for real-time token display (currently waits for full 4096-token response)
7. **Conversation persistence** — `localStorage` for session, optionally DB for cross-device
8. **Keep existing `/dashboard/chat` as "full screen" mode** — link from bubble panel header
9. **Quick actions panel** — floating command pills when bubble first opens (current 10 presets: health, overview, principals, etc.)

### 2B — File Attachments in Chat
*Addresses: Requirement 3 — File attachments that AI can process*

Currently attachment-panel.tsx exists for general file uploads. Chat is text-only.

1. **Add file input to `chat-panel.tsx`** — drag-and-drop zone + file picker; preview thumbnails for images, file names for docs
2. **Create `src/lib/ai/file-processor.ts`** — type router: images → base64 for Claude/Gemini vision; PDFs → `pdf-parse` text extraction; CSV/Excel → `csv-parse`/`xlsx` structured parsing; plain text → pass directly
3. **Update `/api/chat` to accept `multipart/form-data`** — process files through file-processor, inject content into AI message context
4. **Vision support** — for Claude and Gemini (both support image input natively); for OpenAI (GPT-4V); for Ollama (llava model)
5. **Limits**: 10MB per file, 3 files per message, configurable. **Clipboard paste** via Ctrl+V for images
6. **Attachment rendering in chat history** — file thumbnails with download links in message bubbles

---

## Phase 3: Resilience Layer (*depends on 1C for DB, 1B for AI*)

### 3A — Embedded Offline Module (Mini-Repo)
*Addresses: Requirement 6 — Dedicated temporary mini-repo, disconnection fallback strategy*

1. **Create `src/lib/offline/offline-manager.ts`** — master controller: detects connectivity (`navigator.onLine` + periodic `/api/system/health` ping); coordinates DB fallback + AI fallback + storage fallback transitions
2. **Create `src/lib/offline/service-worker.ts`** — register SW for: caching static assets (Next.js pages, JS, CSS), intercepting API requests during offline, queuing failed mutations
3. **Create `src/lib/offline/mutation-queue.ts`** — IndexedDB-backed queue for offline mutations (endpoint, method, body, timestamp, retryCount); replays in FIFO order on reconnect
4. **Create `src/lib/offline/asset-cache.ts`** — precache: dashboard shell, all page JS bundles, fonts, icons; strategy: stale-while-revalidate for pages, cache-first for static assets
5. **Create `src/lib/offline/sync-coordinator.ts`** — orchestrates reconnection: replay mutation queue → trigger DB sync → refresh cached data → notify user
6. **Offline UI indicators** — banner ("Working offline — changes sync when connected"), sync progress bar on reconnect
7. **PWA configuration** — `manifest.json`, service worker registration in layout.tsx
8. **Graceful degradation matrix** — define which features work offline (read all data, create journals/invoices/payments, run reports from local DB) vs. require cloud (GCS uploads, cloud AI providers, user management)

### 3B — Disconnection Strategy & Conflict Resolution
*Addresses: Requirement 6 (deep) — holistic disconnection handling*

1. **Conflict resolution policy** — financial records: flag for manual review if concurrent edit; GL journals: **never auto-resolve**; master data: cloud wins; user content: merge non-overlapping fields
2. **Create `src/lib/offline/conflict-resolver.ts`** — compare local vs cloud record versions, produce resolution or conflict report
3. **Conflict review UI** — `/dashboard/admin/sync-conflicts` page with side-by-side diff, resolve/keep-local/keep-cloud actions
4. **Add `_version` column to key tables** in schema — integer version for optimistic concurrency
5. **Post-sync integrity validators** — trial balance check, journal balance validation, AR/AP aging recalculation
6. **Auto-backup before sync** — snapshot local DB before applying cloud changes

---

## Phase 4: Advanced AI Layer (*depends on Phases 2 + 3*)

### 4A — Supervised Self-Coding AI
*Addresses: Requirement 4 — AI can self-code and enhance itself*

1. **Create `src/lib/ai/code-agent/file-system.ts`** — sandboxed file operations: read, list, search (restricted to `deployed-source/` only; **NO delete, NO write to production paths**)
2. **Create `src/lib/ai/code-agent/code-generator.ts`** — accepts task description + file context → returns `CodeChange[]` (filepath, original, replacement, explanation)
3. **Create `src/lib/ai/code-agent/staging.ts`** — manages staging branch: `ai/enhancement/{timestamp}`, applies changes, runs `tsc --noEmit` + lint, commits with message
4. **Create `src/lib/ai/code-agent/reviewer.ts`** — automated review: TypeScript compilation, Zod schema validation, security scan (no `eval`, no `dangerouslySetInnerHTML`, no raw SQL injection), diff summary
5. **Register code-agent tools in AI** — `read_file`, `search_code`, `list_directory`, `propose_change`, `apply_changeset`; **admin-only access**
6. **Create `/api/ai/code-changes`** — POST: submit enhancement → changeset preview; PUT: approve → apply to staging branch
7. **Code review UI** — `/dashboard/admin/ai-changes` page: pending changesets, diff viewer, approve/reject/modify
8. **Safety guardrails** — max 5 files per changeset, max 200 lines per file, no changes to auth/security/migration without explicit admin approval, auto-rollback on compile failure

### 4B — Dedicated Self-Learning LLM (Ollama + GCP Sync)
*Addresses: Requirements 7 — dedicated own LLM for self-learning with local + GCP sync*

1. **Create `src/lib/ai/learning/data-collector.ts`** — collect from: approved chat interactions (Q&A pairs), approved code changes, common query patterns, domain-specific accounting Q&A; store as JSONL in `data/training/`
2. **Create `src/lib/ai/learning/training-pipeline.ts`** — format data for instruction tuning (Alpaca format); filter: approved only, PII removed, deduplicated
3. **Create `src/lib/ai/learning/gcp-sync.ts`** — bidirectional sync with GCS bucket `aswa-accounting-training`; upload daily, download shared data, merge, track watermark
4. **Create `src/lib/ai/learning/ollama-manager.ts`** — manage Ollama: check status, pull base model (llama3.2 or mistral-small), create Modelfile with ASWA system prompt + domain knowledge, monitor resources
5. **Create `src/lib/ai/learning/fine-tune.ts`** — export JSONL → create Modelfile → `ollama create aswa-accounting-model` → validate with 20 benchmark questions
6. **Training admin UI** — `/dashboard/admin/ai-learning`: enable/disable collection, view data, trigger training, view model stats
7. **Quality gates** — compare fine-tuned model vs Claude on benchmark accounting questions; promote only if accuracy > 85%
8. **PII scrubbing** — remove client names, amounts, identifying info before any data sync
9. **New env vars**: `OLLAMA_MODEL_NAME`, `GCS_TRAINING_BUCKET`, `TRAINING_DATA_COLLECTION`, `TRAINING_SYNC_CRON`

---

## Phase 5: Integration & Hardening

### 5A — End-to-End Wiring
1. Offline-manager → AI router: when offline, auto-switch to Ollama
2. Offline-manager → DB fallback: when Cloud SQL down, switch to local PG
3. Chat bubble → file processor: attachments work in bubble
4. Self-coding → chat: "enhance the invoices page" → generates changeset from bubble
5. Learning → all chat: approved interactions feed training pipeline
6. **System dashboard** — `/dashboard/admin/system`: AI provider status, DB status, sync state, offline mode, training stats

### 5B — Security
1. Code-agent sandboxing — no access to env vars, session secrets, migration files
2. Training data PII — automated detection and scrubbing
3. Offline auth — cached sessions valid 48h offline, re-auth on reconnect
4. Sync integrity — HMAC signatures on journal entries
5. File attachment scanning — strict type validation, size enforcement server-side

### 5C — Verification
1. AI provider unit tests — each adapter independently
2. DB failover integration test — simulate disconnect → verify local takeover → reconnect → verify sync
3. Chat bubble E2E — open, message, minimize, navigate, re-open with history
4. File attachment E2E — upload PDF/CSV/image → verify AI processes
5. Conflict resolution stress test — simultaneous offline edits
6. Security — code-agent path traversal prevention, training data exfiltration prevention

---

## Dependency Graph

```
Phase 1A (UI Colors) ───────────────────────────────────────┐
Phase 1B (AI Abstraction) ──┬── Phase 2A (Chat Bubble) ────┤
                            ├── Phase 2B (Attachments) ─────┤
                            │                                ├── Phase 5 (Integration)
Phase 1C (DB Fallback) ─────┼── Phase 3A (Offline Module) ──┤
                            │   Phase 3B (Conflict Res.) ────┤
                            ├── Phase 4A (Self-Coding) ──────┤
                            └── Phase 4B (Self-Learning) ────┘
```

- **1A, 1B, 1C** — fully parallel (no interdependencies)
- **2A → 2B** — sequential (attachments depend on chat panel UI)
- **3A → 3B** — sequential (conflict resolution depends on offline infra)
- **4A ∥ 4B** — parallel (both depend on 1B + 3A but not each other)

---

## Relevant Files (existing, to modify or reference)

- src/app/api/chat/route.ts — major refactor: extract tools, add streaming, multi-provider
- src/app/dashboard/chat/page.tsx — extract rendering to shared components
- src/app/dashboard/layout.tsx — mount chat bubble, offline banner, sync indicator
- src/app/globals.css — design token CSS custom properties
- src/app/layout.tsx — service worker registration
- src/lib/prisma.ts — replace singleton with connection manager
- src/lib/knowledge.ts — extend with self-learning data
- src/lib/audit.ts — wire to training data collector
- prisma/schema.prisma — sync tables, version columns
- Dockerfile — add git, adjust for local PG
- scripts/startup.sh — dual DB init logic
- src/components/ui/attachment-panel.tsx — reference for file upload patterns

---

## New Dependencies

| Package | Purpose | Phase |
|---------|---------|-------|
| `@google/generative-ai` | Gemini API client | 1B |
| `openai` | OpenAI API client | 1B |
| `ollama` | Ollama client library | 1B |
| `pdf-parse` | PDF text extraction for chat attachments | 2B |
| `sharp` | Image optimization before AI vision | 2B |
| `idb` | IndexedDB wrapper for offline mutation queue | 3A |
| `workbox-webpack-plugin` | Service worker generation | 3A |
| `node-cron` | Scheduled tasks (training sync) | 4B |
| `diff` | Code diff generation for review UI | 4A |

---

## Decisions
- **Local PG over SQLite**: Full PostgreSQL for Prisma compatibility and feature parity with Cloud SQL
- **Supervised self-coding**: AI generates + applies to staging branch only; human approves merge (never auto-deploy)
- **Ollama for local LLM**: Runs locally; training data syncs to GCP for backup/sharing
- **Embedded offline module**: Activates within the app on disconnection; not a separate container
- **Provider chain default**: Claude → Gemini → OpenAI → Ollama (quality-first, local-last)
- **All 8 features equal priority**: Executed in dependency order

## Further Considerations
1. **Cost control**: Multi-provider usage could escalate. Consider token budgets per provider per day and routing routine queries (health checks, simple lookups) to Ollama to save cloud tokens for complex tasks.
2. **Local PG maintenance**: Schema migration alignment — run `prisma migrate deploy` on startup against both databases to prevent drift.
3. **Ollama hardware**: Minimum 8GB RAM for small models, 16GB+ for quality. Auto-detect resources and select model size accordingly."D:\aswa-super-app"