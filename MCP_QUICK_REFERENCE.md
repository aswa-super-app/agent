# MCP Quick Reference

## Setup Checklist
- [ ] Install MCP CLI: `npm install -g @modelcontextprotocol/cli`
- [ ] Gather API keys (OpenAI, Gemini, GitHub, AWS)
- [ ] Set environment variables (or use `.env`)
- [ ] Validate config: `mcp validate --config ./mcp_config.json`
- [ ] Test servers: `mcp test --config ./mcp_config.json`

---

## Command Reference

```bash
# Validation
mcp validate --config ./mcp_config.json

# Test all servers
mcp test --config ./mcp_config.json

# Test specific server
mcp test --server openai --config ./mcp_config.json
mcp test --server github --config ./mcp_config.json
mcp test --server database --config ./mcp_config.json

# List available servers
mcp list --config ./mcp_config.json

# View server details
mcp info --server openai --config ./mcp_config.json

# Debug connection
mcp debug --server openai --config ./mcp_config.json
```

---

## Copilot Integration

Once configured, invoke in VS Code:

```
@openai Create a TypeScript interface for...
@gemini Analyze this code for performance...
@github List open issues in my repo
@database Query the invoices table
@code-analysis Lint this file
```

---

## Environment Variables

**All-in-one export (macOS/Linux):**
```bash
export OPENAI_API_KEY="sk-..."
export GEMINI_API_KEY="..."
export GITHUB_TOKEN="ghp_..."
export DATABASE_URL="postgresql://..."
export AWS_ACCESS_KEY_ID="AKIA..."
export AWS_SECRET_ACCESS_KEY="..."
```

**Windows PowerShell:**
```powershell
$env:OPENAI_API_KEY = "sk-..."
$env:GEMINI_API_KEY = "..."
# ... etc
```

---

## Common Issues

| Issue | Solution |
|-------|----------|
| "API key not found" | Restart VS Code after setting env vars; verify var name matches `mcp_config.json` |
| "Connection timeout" | Check internet; increase `timeout` setting in config |
| "Invalid credentials" | Verify key format; test with provider's curl command |
| "Module not found" | Run `npm install -g @modelcontextprotocol/cli` |
| MCP server won't start | Check for port conflicts; verify node/npm is in PATH |

---

## Next: Agent Enhancement

After MCP is live, enhance agents to leverage new capabilities:

```markdown
# agents/backend-specialist.md
## Available Tools
- @openai: GPT-4 code review & generation
- @database: Real-time schema & query analysis
- @github: PR context & repo insights
```

---

See **MCP_SETUP_GUIDE.md** for detailed walkthroughs.
