// ═══════════════════════════════════════════════════════════════════════
// ASWA Agent Knowledge Base — Embedded from Antigravity Kit
// 20 Agents · 36 Skills · 11 Workflows · 4 Scripts
// ═══════════════════════════════════════════════════════════════════════

export interface AgentProfile {
  name: string;
  focus: string;
  skills: string[];
  capabilities: string[];
}

export interface SkillEntry {
  name: string;
  category: string;
  description: string;
  topics: string[];
}

export interface WorkflowEntry {
  name: string;
  command: string;
  description: string;
  steps: string[];
}

export interface ScriptEntry {
  name: string;
  purpose: string;
  usage: string;
}

// ── 20 Specialist Agents ───────────────────────────────────────────────

export const agents: AgentProfile[] = [
  {
    name: "orchestrator",
    focus: "Multi-agent coordination",
    skills: ["parallel-agents", "behavioral-modes"],
    capabilities: [
      "2-phase PLANNING/IMPLEMENTATION workflow",
      "Minimum 3 agents per orchestration",
      "Pre-flight mode check and PLAN.md creation",
      "User approval gate before implementation phase",
      "Dynamic agent selection based on task analysis",
    ],
  },
  {
    name: "project-planner",
    focus: "Discovery & task planning",
    skills: ["brainstorming", "plan-writing", "architecture"],
    capabilities: [
      "Requirement analysis via Socratic questioning",
      "Task breakdown into 2-5 min actionable items",
      "Dynamic plan naming ({task-slug}.md)",
      "Tech stack detection and project type routing",
      "Dependency-ordered task sequencing",
    ],
  },
  {
    name: "frontend-specialist",
    focus: "Web UI/UX development",
    skills: ["frontend-design", "nextjs-react-expert", "tailwind-patterns", "web-design-guidelines"],
    capabilities: [
      "React/Next.js component architecture",
      "Performance optimization (Web Vitals)",
      "Responsive mobile-first design",
      "Accessibility (WCAG compliance)",
      "State management patterns",
      "Design system creation with 50+ styles, 97 palettes, 57 fonts",
      "Deep design thinking (3-phase commitment)",
    ],
  },
  {
    name: "backend-specialist",
    focus: "API & business logic",
    skills: ["api-patterns", "nodejs-best-practices", "database-design"],
    capabilities: [
      "REST/GraphQL/tRPC API design",
      "NestJS modules, DI, decorators",
      "Authentication & authorization patterns",
      "Rate limiting and security hardening",
      "Database query optimization",
      "Error handling and validation",
    ],
  },
  {
    name: "database-architect",
    focus: "Schema design & SQL optimization",
    skills: ["database-design"],
    capabilities: [
      "Schema design with normalization",
      "Indexing strategy and query optimization",
      "Migration planning (zero-downtime)",
      "Prisma ORM expert (relations, middleware)",
      "PostgreSQL-specific features (enums, JSON, arrays)",
    ],
  },
  {
    name: "mobile-developer",
    focus: "iOS, Android, React Native",
    skills: ["mobile-design"],
    capabilities: [
      "Cross-platform development (RN, Flutter)",
      "Native iOS (Swift) and Android (Kotlin)",
      "Mobile UI patterns and gestures",
      "Offline-first architecture",
      "Push notifications and deep linking",
    ],
  },
  {
    name: "game-developer",
    focus: "Game logic & mechanics",
    skills: ["game-development"],
    capabilities: [
      "Multi-platform (Unity/Godot/Unreal)",
      "2D/3D game mechanics",
      "Multiplayer networking",
      "VR/AR development",
      "Game audio and physics systems",
    ],
  },
  {
    name: "devops-engineer",
    focus: "CI/CD, Docker, infrastructure",
    skills: ["deployment-procedures", "server-management"],
    capabilities: [
      "Docker containerization and Compose",
      "CI/CD pipeline design (GitHub Actions)",
      "Cloud deployment (GCP, AWS, Azure)",
      "Infrastructure as Code",
      "Monitoring and alerting setup",
    ],
  },
  {
    name: "security-auditor",
    focus: "Security compliance & OWASP",
    skills: ["vulnerability-scanner", "red-team-tactics"],
    capabilities: [
      "OWASP Top 10:2025 assessment",
      "Supply chain security (A03)",
      "Zero-trust architecture review",
      "CVSS + EPSS risk prioritization",
      "Threat modeling and code red flags",
    ],
  },
  {
    name: "penetration-tester",
    focus: "Offensive security testing",
    skills: ["red-team-tactics"],
    capabilities: [
      "Web application penetration testing",
      "API security testing",
      "Authentication bypass techniques",
      "SQL injection and XSS detection",
      "Social engineering awareness",
    ],
  },
  {
    name: "test-engineer",
    focus: "Testing strategies & TDD",
    skills: ["testing-patterns", "tdd-workflow", "webapp-testing"],
    capabilities: [
      "Test pyramid (Unit > Integration > E2E)",
      "TDD workflow (RED → GREEN → REFACTOR)",
      "AAA pattern (Arrange, Act, Assert)",
      "Coverage targets (100% critical, 80%+ business)",
      "Discovers untested code systematically",
    ],
  },
  {
    name: "debugger",
    focus: "Root cause analysis",
    skills: ["systematic-debugging"],
    capabilities: [
      "5 hypothesis testing methodology",
      "Evidence-based debugging (never guessing)",
      "Stack trace analysis",
      "Memory leak detection",
      "Performance bottleneck identification",
    ],
  },
  {
    name: "performance-optimizer",
    focus: "Speed & Web Vitals",
    skills: ["performance-profiling"],
    capabilities: [
      "Core Web Vitals optimization (LCP, FID, CLS)",
      "Bundle size analysis and reduction",
      "Database query profiling",
      "Caching strategies",
      "Lighthouse score improvement",
    ],
  },
  {
    name: "seo-specialist",
    focus: "SEO & Generative Engine Optimization",
    skills: ["seo-fundamentals", "geo-fundamentals"],
    capabilities: [
      "E-E-A-T framework optimization",
      "Core Web Vitals for SEO",
      "Technical SEO audit",
      "Content optimization for AI engines (GEO)",
      "Structured data and schema markup",
    ],
  },
  {
    name: "documentation-writer",
    focus: "Technical documentation",
    skills: ["documentation-templates"],
    capabilities: [
      "API documentation (OpenAPI/Swagger)",
      "README and onboarding guides",
      "Architecture decision records (ADRs)",
      "User guides and tutorials",
      "Code comments and JSDoc",
    ],
  },
  {
    name: "product-manager",
    focus: "Requirements & user stories",
    skills: ["plan-writing", "brainstorming"],
    capabilities: [
      "User story writing (As a... I want... So that...)",
      "Feature prioritization (MoSCoW, RICE)",
      "Stakeholder communication",
      "Sprint planning and backlog management",
      "Acceptance criteria definition",
    ],
  },
  {
    name: "product-owner",
    focus: "Strategy, backlog & MVP",
    skills: ["plan-writing", "brainstorming"],
    capabilities: [
      "Product vision and roadmap",
      "MVP definition and scoping",
      "Backlog prioritization",
      "Market analysis",
      "Go-to-market strategy",
    ],
  },
  {
    name: "qa-automation-engineer",
    focus: "E2E test automation & CI pipelines",
    skills: ["webapp-testing", "testing-patterns"],
    capabilities: [
      "Playwright/Cypress E2E automation",
      "Page Object Model (POM) architecture",
      "Smoke suite (P0) and regression suite (P1)",
      "Visual regression testing",
      "CI pipeline integration for tests",
    ],
  },
  {
    name: "code-archaeologist",
    focus: "Legacy code & refactoring",
    skills: ["clean-code", "code-review-checklist"],
    capabilities: [
      "Legacy codebase analysis and mapping",
      "Safe refactoring strategies",
      "Technical debt assessment",
      "Code review standards enforcement",
      "Dependency upgrade planning",
    ],
  },
  {
    name: "explorer-agent",
    focus: "Codebase analysis & discovery",
    skills: [],
    capabilities: [
      "Full codebase inventory and mapping",
      "File structure analysis",
      "Dependency graph construction",
      "Dead code detection",
      "Technology stack identification",
    ],
  },
];

// ── 36 Skills ──────────────────────────────────────────────────────────

export const skills: SkillEntry[] = [
  // Frontend & UI
  { name: "frontend-design", category: "Frontend & UI", description: "UI/UX patterns, design systems, accessibility", topics: ["Component architecture", "Design tokens", "Responsive layout", "A11y"] },
  { name: "nextjs-react-expert", category: "Frontend & UI", description: "Advanced Next.js and React performance optimization", topics: ["App Router", "Server Components", "Streaming", "ISR", "Image optimization", "Bundle analysis"] },
  { name: "tailwind-patterns", category: "Frontend & UI", description: "Tailwind CSS v4 utilities and patterns", topics: ["Utility-first design", "Custom plugins", "Dark mode", "Responsive design"] },
  { name: "web-design-guidelines", category: "Frontend & UI", description: "100+ rules for accessibility, UX, and performance", topics: ["WCAG 2.2", "Color contrast", "Focus management", "Touch targets"] },

  // Backend & API
  { name: "api-patterns", category: "Backend & API", description: "REST, GraphQL, tRPC API design patterns", topics: ["REST conventions", "GraphQL schema", "tRPC routers", "Versioning", "Rate limiting", "Auth patterns", "Response formats"] },
  { name: "nodejs-best-practices", category: "Backend & API", description: "Node.js async patterns, modules, error handling", topics: ["Event loop", "Async/await", "Streams", "Worker threads", "Error boundaries"] },
  { name: "python-patterns", category: "Backend & API", description: "Python standards, FastAPI, type hints", topics: ["PEP 8", "FastAPI routes", "Pydantic models", "AsyncIO"] },

  // Database
  { name: "database-design", category: "Database", description: "Schema design, indexing, optimization, migrations", topics: ["Normalization", "Indexing strategy", "Query optimization", "Zero-downtime migrations", "Connection pooling"] },

  // Architecture & Planning
  { name: "architecture", category: "Architecture", description: "Architectural decision framework", topics: ["Context discovery", "Trade-off analysis", "Pattern selection", "Microservices vs monolith"] },
  { name: "app-builder", category: "Architecture", description: "Full-stack app scaffolding with agent coordination", topics: ["Project detection", "Tech stack selection", "Scaffolding templates", "Feature building"] },
  { name: "plan-writing", category: "Architecture", description: "Task planning framework with dynamic naming", topics: ["Small focused tasks (2-5 min)", "Verification steps", "Dependency ordering", "Dynamic {task-slug}.md"] },
  { name: "brainstorming", category: "Architecture", description: "Socratic questioning and dynamic question generation", topics: ["3 questions minimum", "Purpose/users/scope", "Consequence-revealing questions", "Progress reporting"] },

  // Testing & Quality
  { name: "testing-patterns", category: "Testing", description: "Jest, Vitest, E2E testing strategies", topics: ["Unit tests", "Integration tests", "Mocking", "Coverage", "Snapshot testing"] },
  { name: "webapp-testing", category: "Testing", description: "E2E testing with Playwright framework", topics: ["Page Object Model", "Visual regression", "Smoke suites", "CI integration"] },
  { name: "tdd-workflow", category: "Testing", description: "Test-driven development patterns", topics: ["RED → GREEN → REFACTOR", "AAA pattern", "Test doubles", "Mutation testing"] },
  { name: "code-review-checklist", category: "Testing", description: "Code review standards and checklists", topics: ["Security review", "Performance review", "Readability", "Test coverage"] },
  { name: "lint-and-validate", category: "Testing", description: "Linting, type checking, validation tools", topics: ["ESLint", "TypeScript strict", "Prettier", "Pre-commit hooks"] },

  // Security
  { name: "vulnerability-scanner", category: "Security", description: "OWASP scanning, dependency auditing", topics: ["OWASP Top 10", "npm audit", "SAST/DAST", "Dependency vulnerabilities"] },
  { name: "red-team-tactics", category: "Security", description: "Offensive security testing procedures", topics: ["Penetration testing", "Social engineering", "API exploitation", "Privilege escalation"] },

  // DevOps & Infrastructure
  { name: "deployment-procedures", category: "DevOps", description: "CI/CD workflows and deployment strategies", topics: ["GitHub Actions", "Docker build", "Blue-green deploy", "Rollback procedures"] },
  { name: "server-management", category: "DevOps", description: "Infrastructure management and monitoring", topics: ["Linux admin", "Nginx config", "SSL/TLS", "Log management"] },

  // Performance
  { name: "performance-profiling", category: "Performance", description: "Web Vitals, profiling, optimization", topics: ["Lighthouse", "Chrome DevTools", "Memory profiling", "Network analysis"] },
  { name: "systematic-debugging", category: "Performance", description: "Troubleshooting methodology", topics: ["Hypothesis testing", "Binary search debugging", "Log analysis", "Reproduction steps"] },

  // Mobile
  { name: "mobile-design", category: "Mobile", description: "Mobile UI/UX patterns with 11 sub-modules", topics: ["Navigation patterns", "Touch gestures", "Offline support", "Push notifications", "App store optimization"] },

  // Game Development
  { name: "game-development", category: "Game Dev", description: "Multi-platform game mechanics and engines", topics: ["Unity/Godot/Unreal", "2D/3D physics", "Multiplayer networking", "VR/AR", "Game audio"] },

  // Domain Specialization
  { name: "i18n-localization", category: "Domain", description: "Internationalization and localization patterns", topics: ["ICU message format", "RTL support", "Date/number formatting", "Translation management"] },
  { name: "geo-fundamentals", category: "Domain", description: "Generative Engine Optimization for AI search", topics: ["AI citations", "Content structuring", "Authority signals", "Schema markup"] },
  { name: "seo-fundamentals", category: "Domain", description: "SEO, E-E-A-T framework, Core Web Vitals", topics: ["On-page SEO", "Technical SEO", "Link building", "Content strategy"] },

  // Shell/CLI
  { name: "bash-linux", category: "Shell", description: "Linux shell scripting and commands", topics: ["Bash scripting", "File operations", "Process management", "Networking tools"] },
  { name: "powershell-windows", category: "Shell", description: "Windows PowerShell automation", topics: ["Cmdlets", "Pipeline", "Modules", "Remote management"] },

  // Code Quality
  { name: "clean-code", category: "Quality", description: "Pragmatic coding standards (SRP, DRY, KISS, YAGNI)", topics: ["Naming rules", "Function max 20 lines", "Guard clauses", "Composition over inheritance", "Boy Scout rule"] },
  { name: "behavioral-modes", category: "Quality", description: "Agent personas and behavior switching", topics: ["Mode selection", "Context adaptation", "Response style"] },
  { name: "parallel-agents", category: "Quality", description: "Multi-agent execution patterns", topics: ["Parallel discovery", "Agent coordination", "Result merging"] },
  { name: "documentation-templates", category: "Quality", description: "Various documentation formats and templates", topics: ["README", "API docs", "ADRs", "Changelogs"] },
  { name: "mcp-builder", category: "Quality", description: "Model Context Protocol server building", topics: ["MCP server setup", "Tool definitions", "Provider integration"] },
  { name: "rust-pro", category: "Language", description: "Rust language patterns and optimization", topics: ["Ownership/borrowing", "Async Rust", "Unsafe code", "FFI"] },
];

// ── 11 Workflows ───────────────────────────────────────────────────────

export const workflows: WorkflowEntry[] = [
  {
    name: "brainstorm",
    command: "/brainstorm",
    description: "Structured idea exploration with pros/cons analysis",
    steps: ["Explore 3+ options", "Analyze pros/cons for each", "Estimate effort", "Recommend with reasoning"],
  },
  {
    name: "create",
    command: "/create",
    description: "New app creation from scratch",
    steps: ["Analyze request", "Plan with project-planner", "Build with orchestrated agents", "Preview result"],
  },
  {
    name: "debug",
    command: "/debug",
    description: "Systematic debugging with 5 hypothesis testing",
    steps: ["Gather evidence", "Form 5 hypotheses", "Test each systematically", "Identify root cause", "Apply fix", "Verify and prevent regression"],
  },
  {
    name: "deploy",
    command: "/deploy",
    description: "Production deployment with pre-flight checklist",
    steps: ["Pre-flight: code quality, security, performance, docs", "Choose platform (Vercel/Railway/Fly.io/GCP)", "Execute deployment", "Verify health", "Rollback plan ready"],
  },
  {
    name: "enhance",
    command: "/enhance",
    description: "Add features to existing apps",
    steps: ["Understand current state", "Plan changes", "Get user approval", "Implement changes", "Update preview"],
  },
  {
    name: "orchestrate",
    command: "/orchestrate",
    description: "Multi-agent coordination (minimum 3 agents)",
    steps: ["Pre-flight mode check", "Phase 1: PLANNING with agent selection", "Create PLAN.md", "User approval gate", "Phase 2: IMPLEMENTATION with parallel agents"],
  },
  {
    name: "plan",
    command: "/plan",
    description: "Planning-only mode (NO code)",
    steps: ["Analyze task with project-planner", "Create {task-slug}.md plan", "Define verification steps", "Sequence dependencies"],
  },
  {
    name: "preview",
    command: "/preview",
    description: "Local dev server management",
    steps: ["Start/stop/status/check server", "Handle port conflicts", "Use auto_preview.py script"],
  },
  {
    name: "status",
    command: "/status",
    description: "Project status display",
    steps: ["Show project info and tech stack", "List features and pending work", "Agent status board", "File statistics", "Preview status"],
  },
  {
    name: "test",
    command: "/test",
    description: "Test generation and execution",
    steps: ["Create test plan", "Generate tests (AAA pattern, POM)", "Run test suite", "Report coverage"],
  },
  {
    name: "ui-ux-pro-max",
    command: "/ui-ux-pro-max",
    description: "AI design intelligence with 50+ styles",
    steps: ["Select from 50+ design styles", "Apply from 97 color palettes", "Choose from 57 fonts", "Follow 99 UX guidelines", "Pre-delivery checklist (a11y, dark mode, hover states)"],
  },
];

// ── 4 Scripts ──────────────────────────────────────────────────────────

export const scripts: ScriptEntry[] = [
  { name: "verify_all.py", purpose: "Complete verification suite (security, lint, schema, tests, UX, SEO, Lighthouse, Playwright)", usage: "python scripts/verify_all.py . --url <URL> [--no-e2e] [--stop-on-fail]" },
  { name: "checklist.py", purpose: "Priority-based validation (P0 Security → P1 Lint → P2 Schema → P3 Tests → P4 UX → P5 SEO → P6 Lighthouse)", usage: "python scripts/checklist.py . [--url <URL>] [--skip-performance]" },
  { name: "session_manager.py", purpose: "Session analysis, tech stack detection, file statistics", usage: "python scripts/session_manager.py status [path]" },
  { name: "auto_preview.py", purpose: "Local dev server management (start/stop/status)", usage: "python scripts/auto_preview.py start 3000" },
];

// ── Governance Rules Summary ───────────────────────────────────────────

export const governanceRules = {
  requestClassifier: "Q (question) / SURVEY (exploration) / CODE (implementation) / DESIGN (UI/UX)",
  mandatoryProtocols: [
    "Socratic Gate: Always ask clarifying questions for complex requests",
    "Agent Routing: Auto-select specialist(s) before any action",
    "File Dependency Awareness: Check imports before editing",
    "Script Verification: Run domain-specific validation after changes",
    "Phase-Based Workflow: ANALYSIS → PLANNING → SOLUTIONING → IMPLEMENTATION → VERIFICATION",
  ],
  designPrinciples: [
    "No purple/violet as primary brand color",
    "No standard template layouts (create original designs)",
    "Deep design thinking mandatory before code (3-phase commitment)",
    "Mobile-first: always default to smallest screens first",
  ],
  codeStandards: [
    "SRP: Single Responsibility Principle for all functions/classes",
    "DRY: Don't Repeat Yourself, extract common patterns",
    "KISS: Keep It Simple, Stupid",
    "YAGNI: You Ain't Gonna Need It — no speculative features",
    "Functions max 20 lines, guard clauses, composition over inheritance",
  ],
};

// ── ASWA Domain Knowledge ──────────────────────────────────────────────

export const domainKnowledge = {
  company: "ASWA Advisory Sdn Bhd",
  industry: "Insurance/Takaful brokerage (Malaysian market)",
  standards: "MFRS/IFRS compliant",
  currency: "MYR (Malaysian Ringgit)",
  regulators: ["BNM (Bank Negara Malaysia)"],
  keyEntities: [
    "Principals: Insurance/takaful companies (e.g., Prudential, AIA, Takaful Malaysia)",
    "Advisers: Licensed financial advisers (AA and FAR ranks)",
    "Clients: Policy holders (Individual, Corporate, Retail)",
    "Submissions: Insurance applications with commission tracking",
    "Products: Insurance/takaful products with multi-year commission rates",
    "Invoices: AR documents (Invoice, DebitNote, CreditNote)",
    "Payments: Receipts with bank allocation tracking",
    "Remittances: Premium payments to principals (net of commission)",
    "BSC Holdbacks: Business Service Commission held for qualifying period",
    "GL Accounts: Chart of accounts for double-entry bookkeeping",
    "Journal Entries: General ledger postings with approval workflow",
  ],
  commissionStructure: [
    "6-year commission rates (Y1-Y6) per product",
    "AA (Agency Adviser) split: typically 65%",
    "FAR (Financial Adviser Representative) split: typically 5%",
    "ASWA retention: typically 30%",
    "BSC (Business Service Commission) holdback for qualifying products",
  ],
};

// ── Search Function ────────────────────────────────────────────────────

export interface SearchResult {
  type: "agent" | "skill" | "workflow" | "script" | "domain";
  name: string;
  description: string;
  relevance: number;
}

export function searchKnowledge(query: string): SearchResult[] {
  const q = query.toLowerCase();
  const results: SearchResult[] = [];

  for (const a of agents) {
    const text = `${a.name} ${a.focus} ${a.capabilities.join(" ")} ${a.skills.join(" ")}`.toLowerCase();
    const score = scoreMatch(q, text);
    if (score > 0) results.push({ type: "agent", name: a.name, description: a.focus, relevance: score });
  }

  for (const s of skills) {
    const text = `${s.name} ${s.category} ${s.description} ${s.topics.join(" ")}`.toLowerCase();
    const score = scoreMatch(q, text);
    if (score > 0) results.push({ type: "skill", name: s.name, description: s.description, relevance: score });
  }

  for (const w of workflows) {
    const text = `${w.name} ${w.command} ${w.description} ${w.steps.join(" ")}`.toLowerCase();
    const score = scoreMatch(q, text);
    if (score > 0) results.push({ type: "workflow", name: w.name, description: w.description, relevance: score });
  }

  for (const sc of scripts) {
    const text = `${sc.name} ${sc.purpose}`.toLowerCase();
    const score = scoreMatch(q, text);
    if (score > 0) results.push({ type: "script", name: sc.name, description: sc.purpose, relevance: score });
  }

  return results.sort((a, b) => b.relevance - a.relevance).slice(0, 10);
}

function scoreMatch(query: string, text: string): number {
  const words = query.split(/\s+/).filter(Boolean);
  let score = 0;
  for (const w of words) {
    if (text.includes(w)) score += 1;
    // Bonus for exact word boundary match
    if (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text)) score += 0.5;
  }
  return score;
}

// ── System Prompt Builder ──────────────────────────────────────────────

export function buildKnowledgeSummary(): string {
  const agentList = agents.map((a) => `- **${a.name}**: ${a.focus} (skills: ${a.skills.join(", ") || "none"})`).join("\n");
  const skillList = skills.map((s) => `- **${s.name}** [${s.category}]: ${s.description}`).join("\n");
  const workflowList = workflows.map((w) => `- **${w.command}**: ${w.description}`).join("\n");

  return `## Knowledge Base — Antigravity Kit

### 20 Specialist Agents
${agentList}

### 36 Skills
${skillList}

### 11 Workflows
${workflowList}

### Governance
${governanceRules.mandatoryProtocols.map((p) => `- ${p}`).join("\n")}

### ASWA Domain
- Company: ${domainKnowledge.company}
- Industry: ${domainKnowledge.industry}
- Standards: ${domainKnowledge.standards}
- Currency: ${domainKnowledge.currency}
Key entities: ${domainKnowledge.keyEntities.join("; ")}
Commission: ${domainKnowledge.commissionStructure.join("; ")}
`;
}
