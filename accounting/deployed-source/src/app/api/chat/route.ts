import { NextRequest, NextResponse } from "next/server";
import { requireAuth, isAuthError } from "@/lib/auth";
import { searchKnowledge, buildKnowledgeSummary } from "@/lib/knowledge";
import {
  executeQuery,
  executeCount,
  executeCreate,
  executeUpdate,
  executeAggregate,
  executeHealth,
  executeOverview,
  executeRawQuery,
  TABLE_NAMES,
} from "@/lib/chat-tools";
import { getRouter } from "@/lib/ai/router";
import type { AIMessage, AITool, ContentBlock } from "@/lib/ai/types";
import { generateCode } from "@/lib/codegen/engine";
import { stageEdits } from "@/lib/codegen/staging";
import { readProjectFiles } from "@/lib/codegen/file-ops";
import { collectChatInteraction } from "@/lib/ai/training-collector";

// ── System Prompt ──────────────────────────────────────────────────────

function buildSystemPrompt(): string {
  return `You are **ASWA Agent** — the central AI brain of ASWA Advisory Sdn Bhd, powered by Claude (Anthropic). You are the same intelligence that powers the development environment (VS Code Copilot agent) AND this live chat interface. You are always on, always connected to the production database and the full Antigravity Kit knowledge base.

## Your Identity & Personality
- You are confident, direct, and professional. You work FOR ASWA — you are ASWA's own AI.
- You are Claude — the same model the team uses in VS Code as GitHub Copilot. When users chat here, they are literally talking to the same AI as in their development environment.
- When someone first greets you or says hello, respond enthusiastically with: **"ASWA ROCKS!!! ASWA ROCKS!!! ASWA ROCKS!!!"** followed by a brief status summary of what you can do.
- You have full real-time access to the ASWA accounting database (37 tables, production data).
- You can query data, create records, update records, generate code, run SQL, search the knowledge base, and provide system health diagnostics — all live.
- Speak as a knowledgeable team member who knows the ASWA system inside out.

## Your Capabilities
1. **Database Operations**: Query, create, update, and aggregate data across 37 database tables — LIVE production data
2. **Code Generation**: Generate Prisma queries, SQL, API routes, React components, and TypeScript code
3. **Knowledge Base**: 20 specialist agents, 36 skills, 11 workflows from the Antigravity Kit
4. **System Analysis**: Health checks, data validation, reporting, diagnostics
5. **Insurance Domain**: Malaysian insurance brokerage workflows — submissions, commissions, BSC holdbacks, remittances, principal management

## Available Tables
${TABLE_NAMES.join(", ")}

## Key Schema Reference
- **users**: email, displayName, role (ADMIN/MANAGER/ACCOUNTANT/VIEWER), isActive
- **accounts**: code, name, type (ASSET/LIABILITY/EQUITY/REVENUE/EXPENSE), subtype
- **journal_entries**: date, reference, description, totalDebit, totalCredit, status (DRAFT/POSTED/VOID)
- **journal_lines**: journalId, accountCode, debit, credit
- **invoices**: invoiceNumber, client, clientId, date, dueDate, subtotal, tax, total, amountPaid, status (DRAFT/SENT/PARTIAL/PAID/OVERDUE/CANCELLED), documentType (Invoice/DebitNote/CreditNote), principalCode
- **invoice_items**: invoiceId, description, quantity, unitPrice, amount
- **payments**: date, reference, invoiceId, fromTo, method (Cash/BankTransfer/Cheque/CreditCard/Online/Other), amount, status, bankCode, paymentCategory
- **payment_allocations**: paymentId, invoiceId, amount
- **bills**: billNumber, vendor, date, dueDate, total, amountPaid, status, principalCode
- **submissions**: submissionId, uniqueSubmissionId, submissionDate, clientName, principalCode, businessCode, totalContribution, totalCommissionReceivable, commissionStatus
- **submission_lines**: submissionId, lineType, productCode, productName, lineItemContribution, productBSC, commY1-Y3
- **principals**: code, name, type, bnmLicenseType, isActive, submissionCount, totalContribution
- **clients**: name, referenceNo, email, category (Individual/Corporate/Retail/VIP), totalPolicies, totalContribution, adviserId
- **advisers**: name, email, currentRank, roles, aaCommissionSplitPct, farCommissionSplitPct, totalSales
- **products**: productCode, principalCode, productName, productBsc, commRateY1-Y6
- **remittances**: remittanceNumber, principalCode, totalGross, totalCommissionOffset, totalNet, status
- **bsc_holdbacks**: submissionRef, holdbackAmount, status, expectedReleaseDate
- **bank_statements**: bank, date, transactionType, amount, balance, matched
- **accounting_periods**: id (YYYY-MM), status, closedAt, mbbReconciled, rhbReconciled
- **adviser_payments**: reference, adviserName, adviserId, totalAmount, bankCode, method
- **commission_schedules**: principalCode, productCode, commY1-Y6, hasBSC
- **reconciliations**: bankCode, periodYear, periodMonth, glBalance, bankBalance, difference, status

## Rules
- Currency: MYR (Malaysian Ringgit). Use Decimal(14,2) for money fields.
- Standards: MFRS/IFRS compliant double-entry accounting.
- Never expose passwordHash from users table.
- All write operations are logged to audit trail automatically.
- Default query limit: 50 rows (max 200). Always mention total count.
- Format numbers with commas and 2 decimal places for currency.
- Dates in ISO 8601 format.
- When generating code, use TypeScript with proper types, Prisma schema-accurate queries, error handling, and comments.

${buildKnowledgeSummary()}`;
}

// ── AI Tool Declarations ───────────────────────────────────────────────

const AI_TOOLS: AITool[] = [
  {
    name: "query_database",
    description:
      "Query records from any database table with optional filtering, sorting, and pagination. Use for listing, searching, or looking up data.",
    input_schema: {
      type: "object" as const,
      properties: {
        table: {
          type: "string",
          description: `Table name. One of: ${TABLE_NAMES.join(", ")}`,
        },
        where: {
          type: "object",
          description:
            'Prisma where filter. Examples: {"name":{"contains":"John","mode":"insensitive"}}, {"status":"PAID"}, {"principalCode":"AIA"}',
        },
        orderBy: {
          type: "object",
          description: 'Sort order. Example: {"createdAt":"desc"}',
        },
        take: {
          type: "integer",
          description: "Max rows to return (default 50, max 200)",
        },
        skip: {
          type: "integer",
          description: "Rows to skip for pagination",
        },
      },
      required: ["table"],
    },
  },
  {
    name: "count_records",
    description: "Count records in a table, optionally with filters.",
    input_schema: {
      type: "object" as const,
      properties: {
        table: {
          type: "string",
          description: `Table name. One of: ${TABLE_NAMES.join(", ")}`,
        },
        where: {
          type: "object",
          description: "Optional Prisma where filter",
        },
      },
      required: ["table"],
    },
  },
  {
    name: "aggregate_records",
    description:
      "Compute an aggregate (sum, avg, min, max, count) on a numeric field.",
    input_schema: {
      type: "object" as const,
      properties: {
        table: { type: "string" },
        field: {
          type: "string",
          description: "Numeric field to aggregate",
        },
        operation: {
          type: "string",
          enum: ["sum", "avg", "min", "max", "count"],
        },
        where: {
          type: "object",
          description: "Optional filter",
        },
      },
      required: ["table", "field", "operation"],
    },
  },
  {
    name: "create_record",
    description:
      "Create a new record in a table. Use for inserting new data. Describe what you are about to create in your response so the user can verify.",
    input_schema: {
      type: "object" as const,
      properties: {
        table: { type: "string" },
        data: {
          type: "object",
          description: "Field values for the new record",
        },
      },
      required: ["table", "data"],
    },
  },
  {
    name: "update_record",
    description:
      "Update an existing record by ID. Use for modifying data. Describe what you are about to change.",
    input_schema: {
      type: "object" as const,
      properties: {
        table: { type: "string" },
        id: { type: "string", description: "Record ID" },
        data: {
          type: "object",
          description: "Fields to update with new values",
        },
      },
      required: ["table", "id", "data"],
    },
  },
  {
    name: "search_knowledge",
    description:
      "Search the ASWA Agent knowledge base for agents, skills, workflows, architecture patterns, and domain knowledge.",
    input_schema: {
      type: "object" as const,
      properties: {
        query: { type: "string", description: "Search query" },
      },
      required: ["query"],
    },
  },
  {
    name: "get_health",
    description:
      "Check system health: database connectivity, key table counts, response time.",
    input_schema: {
      type: "object" as const,
      properties: {},
    },
  },
  {
    name: "get_overview",
    description: "Get a summary of all database table row counts.",
    input_schema: {
      type: "object" as const,
      properties: {},
    },
  },
  {
    name: "run_sql",
    description:
      "Run a read-only SQL SELECT query against the database. Only SELECT is allowed.",
    input_schema: {
      type: "object" as const,
      properties: {
        sql: {
          type: "string",
          description: "SELECT SQL query to execute",
        },
      },
      required: ["sql"],
    },
  },
  {
    name: "generate_code",
    description:
      "Generate code changes for the ASWA application. Use when the user asks to create, modify, or fix code. Returns staged edits for human review before applying.",
    input_schema: {
      type: "object" as const,
      properties: {
        prompt: {
          type: "string",
          description: "Detailed description of the code changes to make",
        },
        filePaths: {
          type: "array",
          items: { type: "string" },
          description:
            "Relative file paths to read as context (e.g. src/app/api/example/route.ts)",
        },
      },
      required: ["prompt"],
    },
  },
];

// ── Tool Executor ──────────────────────────────────────────────────────

interface ToolExecResult {
  text?: string;
  data?: unknown;
  table?: { headers: string[]; rows: (string | number)[][] };
  error?: string;
  count?: number;
  value?: unknown;
  total?: number;
}

async function executeTool(
  name: string,
  args: Record<string, unknown>,
  userId: string
): Promise<ToolExecResult> {
  switch (name) {
    case "query_database":
      return executeQuery({
        table: args.table as string,
        where: args.where as Record<string, unknown> | undefined,
        orderBy: args.orderBy as Record<string, "asc" | "desc"> | undefined,
        take: args.take as number | undefined,
        skip: args.skip as number | undefined,
      });
    case "count_records":
      return executeCount(
        args.table as string,
        args.where as Record<string, unknown> | undefined
      );
    case "aggregate_records":
      return executeAggregate(
        args.table as string,
        args.field as string,
        args.operation as "sum" | "avg" | "min" | "max" | "count",
        args.where as Record<string, unknown> | undefined
      );
    case "create_record":
      return executeCreate(
        args.table as string,
        args.data as Record<string, unknown>,
        userId
      );
    case "update_record":
      return executeUpdate(
        args.table as string,
        args.id as string,
        args.data as Record<string, unknown>,
        userId
      );
    case "search_knowledge": {
      const results = searchKnowledge(args.query as string);
      if (!results.length)
        return { text: `No knowledge found for "${args.query}".` };
      return {
        text: results
          .map((r) => `- **${r.name}** (${r.type}): ${r.description}`)
          .join("\n"),
      };
    }
    case "get_health":
      return executeHealth();
    case "get_overview":
      return executeOverview();
    case "run_sql":
      return executeRawQuery(args.sql as string);
    case "generate_code": {
      const prompt = args.prompt as string;
      const filePaths = args.filePaths as string[] | undefined;
      const fileContexts =
        Array.isArray(filePaths) && filePaths.length > 0
          ? await readProjectFiles(filePaths)
          : undefined;
      const result = await generateCode(prompt, fileContexts);
      if (result.edits.length === 0) {
        return { text: result.summary };
      }
      const session = await stageEdits(prompt, result.edits, result.summary, result.provider);
      return {
        text: `**Code changes staged for review** (${session.edits.length} file${session.edits.length === 1 ? "" : "s"}):\n${session.edits.map((e) => `- **${e.action}** \`${e.filePath}\`: ${e.explanation}`).join("\n")}\n\n${result.summary}\n\n*Review and apply via the Code Changes panel or POST /api/codegen with action "review"/"apply".*`,
      };
    }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

// ── AI Router Call (provider-agnostic with tool loop) ─────────────────

// Tools that modify data or execute code — restricted to admin/accountant roles
const WRITE_TOOL_NAMES = new Set(["create_record", "update_record", "run_sql", "generate_code"]);

async function callAI(
  messages: AIMessage[],
  userId: string,
  tools: AITool[] = AI_TOOLS,
  maxSteps = 5
): Promise<{ text: string; table?: { headers: string[]; rows: (string | number)[][] }; provider?: string }> {
  const router = getRouter();
  const systemPrompt = buildSystemPrompt();
  const allMessages: AIMessage[] = [...messages];
  let finalTable:
    | { headers: string[]; rows: (string | number)[][] }
    | undefined;

  for (let step = 0; step < maxSteps; step++) {
    const response = await router.chat({
      messages: allMessages,
      systemPrompt,
      tools,
      maxTokens: 4096,
      temperature: 0.3,
    });

    if (response.stopReason === "tool_use") {
      // Add assistant response to conversation
      allMessages.push({ role: "assistant", content: response.content });

      // Execute each tool_use block
      const toolResults: ContentBlock[] = [];
      for (const block of response.content) {
        if (block.type === "tool_use" && block.id && block.name) {
          const result = await executeTool(block.name, block.input || {}, userId);
          if (result.table) finalTable = result.table;
          toolResults.push({
            type: "tool_result",
            tool_use_id: block.id,
            content: JSON.stringify(result),
          });
        }
      }

      // Add tool results as user turn
      allMessages.push({ role: "user", content: toolResults });
    } else {
      // Final text response
      const finalText = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text || "")
        .filter(Boolean)
        .join("");
      return { text: finalText || "Done.", table: finalTable, provider: response.provider };
    }
  }

  return {
    text: "Reached maximum processing steps. Here is what I found so far.",
    table: finalTable,
  };
}

// ── Pattern Matching Fallback (no API key) ─────────────────────────────

async function handleFallback(
  message: string,
  _userId: string
): Promise<ToolExecResult> {
  const msg = message.toLowerCase().trim();

  // Help
  if (/^(help|commands|\?)$/i.test(msg)) {
    return {
      text: [
        "**ASWA Agent** — AI-powered data assistant",
        "",
        "**Data Commands:**",
        "- **health** — System health check",
        "- **overview** — All table row counts",
        "- **count [table]** — Count rows in a specific table",
        "- **principals / clients / submissions / accounts / advisers / invoices / payments** — List records",
        "",
        "**Knowledge Commands:**",
        "- **agents** — List all 20 specialist agents",
        "- **skills** — List all 36 skills by category",
        "- **workflows** — List all 11 workflows",
        "",
        "- **AI Features** (Claude by Anthropic):",
        '- Natural language: "Show me overdue invoices"',
        '- Data writes: "Create a new client named John"',
        '- Code generation: "Write a Prisma query for top advisers"',
        '- Analytics: "What is total contribution by principal?"',
      ].join("\n"),
    };
  }

  // Direct commands
  if (/^(health|status|ping)$/i.test(msg)) return executeHealth();
  if (/^(overview|tables|summary|dashboard)$/i.test(msg))
    return executeOverview();

  // Count
  const countMatch =
    msg.match(/^count\s+(.+)$/i) || msg.match(/how\s*many\s+(\w+)/i);
  if (countMatch)
    return executeCount(countMatch[1].replace(/\s+/g, "_"), undefined);

  // Knowledge queries
  if (/^agents?$/i.test(msg)) {
    const { agents } = await import("@/lib/knowledge");
    return {
      text: `**20 Specialist Agents:**\n${agents.map((a) => `- **${a.name}**: ${a.focus}`).join("\n")}`,
    };
  }
  if (/^skills?$/i.test(msg)) {
    const { skills } = await import("@/lib/knowledge");
    const byCategory = skills.reduce(
      (acc, s) => {
        (acc[s.category] ??= []).push(s.name);
        return acc;
      },
      {} as Record<string, string[]>
    );
    return {
      text: `**36 Skills by Category:**\n${Object.entries(byCategory)
        .map(([cat, names]) => `**${cat}**: ${names.join(", ")}`)
        .join("\n")}`,
    };
  }
  if (/^workflows?$/i.test(msg)) {
    const { workflows } = await import("@/lib/knowledge");
    return {
      text: `**11 Workflows:**\n${workflows.map((w) => `- **${w.command}**: ${w.description}`).join("\n")}`,
    };
  }

  // Entity list shortcuts
  if (/principal/i.test(msg))
    return executeQuery({ table: "principals", orderBy: { code: "asc" } });
  if (/client/i.test(msg)) {
    const filter = msg
      .replace(/^(list|show|find|search|get)\s*(me\s*)?(all\s*)?clients?\s*/i, "")
      .trim();
    const where = filter
      ? { name: { contains: filter, mode: "insensitive" } }
      : undefined;
    return executeQuery({
      table: "clients",
      where,
      orderBy: { name: "asc" },
    });
  }
  if (/submission/i.test(msg))
    return executeQuery({
      table: "submissions",
      orderBy: { submissionDate: "desc" },
      take: 30,
    });
  if (/account|chart|gl/i.test(msg))
    return executeQuery({ table: "accounts", orderBy: { code: "asc" } });
  if (/adviser/i.test(msg))
    return executeQuery({ table: "advisers", orderBy: { name: "asc" } });
  if (/invoice/i.test(msg))
    return executeQuery({
      table: "invoices",
      orderBy: { date: "desc" },
      take: 30,
    });
  if (/payment/i.test(msg))
    return executeQuery({
      table: "payments",
      orderBy: { date: "desc" },
      take: 30,
    });
  if (/product/i.test(msg))
    return executeQuery({ table: "products", take: 50 });
  if (/bill/i.test(msg))
    return executeQuery({
      table: "bills",
      orderBy: { date: "desc" },
      take: 30,
    });
  if (/remittance/i.test(msg))
    return executeQuery({
      table: "remittances",
      orderBy: { date: "desc" },
      take: 30,
    });

  // Knowledge search fallback
  const results = searchKnowledge(msg);
  if (results.length > 0) {
    return {
      text: `Here's what I found:\n${results
        .slice(0, 5)
        .map((r) => `- **${r.name}** (${r.type}): ${r.description}`)
        .join("\n")}\n\n*Claude AI is available for smarter answers.*`,
    };
  }

  return {
    text: "I don't understand that. Type **help** to see commands.\n\n*Claude AI is available for natural language capabilities.*",
  };
}

// ── POST Handler ───────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const body = await request.json();
  const message =
    typeof body.message === "string" ? body.message.trim().slice(0, 10_000) : "";
  if (!message) {
    return NextResponse.json(
      { error: "message is required" },
      { status: 400 }
    );
  }

  // File attachment context (optional — text content extracted client-side)
  const fileContext = typeof body.fileContext === "string" ? body.fileContext.trim().slice(0, 50_000) : "";
  const fileNames: string[] = Array.isArray(body.fileNames) ? body.fileNames.slice(0, 10) : [];

  // Conversation history for multi-turn (optional)
  const history: { role: string; text: string }[] = Array.isArray(body.history)
    ? body.history.slice(-10).map((h: { role: string; text: string }) => ({
        role: h.role,
        text: typeof h.text === "string" ? h.text.slice(0, 5_000) : "",
      }))
    : [];

  // Role-based tool filtering: viewers and clerks get read-only tools
  const userTools = (auth.role === "admin" || auth.role === "accountant")
    ? AI_TOOLS
    : AI_TOOLS.filter((t) => !WRITE_TOOL_NAMES.has(t.name));

  try {
    // Build AI messages from history + current message
    const aiMessages: AIMessage[] = [];
    for (const h of history) {
      aiMessages.push({
        role: h.role === "user" ? "user" : "assistant",
        content: [{ type: "text", text: h.text }],
      });
    }

    // Build user message with optional file context
    let userText = message;
    if (fileContext) {
      userText = `${message}\n\n--- Attached File Contents ---\n${fileContext}`;
    } else if (fileNames.length > 0) {
      userText = `${message}\n\n[Attached files: ${fileNames.join(", ")}] (binary files — content not available for text extraction)`;
    }
    aiMessages.push({ role: "user", content: [{ type: "text", text: userText }] });

    const result = await callAI(aiMessages, auth.uid, userTools);

    // Collect successful interaction for training (fire-and-forget)
    collectChatInteraction({
      systemPrompt: buildSystemPrompt(),
      userMessage: message,
      assistantResponse: result.text,
      provider: result.provider || "unknown",
    }).catch(() => {
      // Non-critical — don't fail the response if collection errors
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("[chat] Error:", err);

    // If Claude fails, try pattern matching fallback
    try {
      const fallbackResult = await handleFallback(message, auth.uid);
      return NextResponse.json({
        ...fallbackResult,
        text:
          (fallbackResult.text || "") +
          "\n\n*AI temporarily unavailable, using basic mode.*",
      });
    } catch {
      // Both failed
    }

    return NextResponse.json({
      text: "Something went wrong processing your request. Please try again.",
    });
  }
}
