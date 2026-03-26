# MCP Integration Setup Guide

## Overview
Model Context Protocol (MCP) servers extend your Antigravity Kit with external AI APIs, code analysis, databases, and cloud platform integrations.

---

## 1. AI Model Providers

### OpenAI (GPT-4, GPT-3.5, etc.)
1. Go to [platform.openai.com](https://platform.openai.com/api/keys)
2. Create an API key
3. Add to environment or `mcp_config.json`:
```env
OPENAI_API_KEY=sk-your-actual-key-here
```

### Google Gemini
1. Go to [ai.google.dev/](https://ai.google.dev/)
2. Create API key
3. Add to environment:
```env
GEMINI_API_KEY=your-actual-key-here
```

---

## 2. GitHub Integration

### For Code Analysis & PR Integration
1. Create Personal Access Token at [github.com/settings/tokens](https://github.com/settings/tokens)
2. Scopes needed: `repo`, `read:org`, `gist`
3. Add to environment:
```env
GITHUB_TOKEN=ghp_your-actual-token-here
```

---

## 3. Database Tools

### PostgreSQL (via DATABASE_URL)
Configure your database connection:
```env
DATABASE_URL=postgresql://username:password@localhost:5432/database_name
```

For Prisma projects, copy from `.env.local`:
```bash
# Already defined in your IBMS backend
DATABASE_URL=postgresql://user:pass@localhost:5432/ibms_db
```

---

## 4. Cloud Platform Integration

### AWS
1. Create IAM user at [console.aws.amazon.com/iam](https://console.aws.amazon.com/iam)
2. Generate access keys
3. Add to environment:
```env
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=us-east-1
```

### Azure & GCP
Similar approach — create service principal/credentials in respective consoles

---

## 5. Installation & Validation

### Install MCP CLI
```bash
npm install -g @modelcontextprotocol/cli
```

### Validate Configuration
```bash
mcp validate --config ./mcp_config.json
```

### Test Connections
```bash
mcp test --config ./mcp_config.json
mcp test --server openai --config ./mcp_config.json
mcp test --server github --config ./mcp_config.json
```

---

## 6. Environment Setup

### Option A: System Environment Variables
```bash
# Windows (PowerShell)
$env:OPENAI_API_KEY = "sk-..."
$env:GEMINI_API_KEY = "..."
$env:GITHUB_TOKEN = "ghp_..."
```

### Option B: .env File (Recommended for Development)
Create `~/.gemini/antigravity/.env`:
```env
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...
GITHUB_TOKEN=ghp_...
DATABASE_URL=postgresql://...
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
CONTEXT7_API_KEY=...
```

Then load in VS Code:
```json
// settings.json
{
  "terminal.integrated.env.windows": {
    "OPENAI_API_KEY": "${env:OPENAI_API_KEY}",
    "GEMINI_API_KEY": "${env:GEMINI_API_KEY}"
  }
}
```

### Option C: VS Code Secrets
```bash
# Use VS Code's built-in secret storage
code --list-extensions
# VS Code will encrypt and store sensitive values
```

---

## 7. Using MCP Servers in Your Workflow

### Invoke OpenAI Models
```
@ai-model openai-gpt4
Use OpenAI's GPT-4 for this task
```

### Invoke Gemini
```
@ai-model gemini-pro
Analyze this code with Gemini
```

### Trigger Code Analysis
```
@code-analysis lint this file
@database query the user table
@github fetch recent PRs
```

---

## 8. Troubleshooting

### "API Key not found"
- Check environment variable is set
- Verify `mcp_config.json` references correct env var name
- Restart VS Code after setting env vars

### "Connection timeout"
- Verify internet connection
- Check API endpoint availability
- Increase `timeout` in `mcp_config.json` (default 30000ms)

### "Invalid credentials"
- Verify API key format (OpenAI: starts with `sk-`)
- Ensure no extra whitespace in env var
- Test key directly with provider's CLI tool

---

## 9. Security Best Practices

✅ **Do:**
- Store API keys in environment variables, never in git
- Use `.gitignore` to exclude `.env` files
- Rotate keys periodically
- Use IAM roles instead of access keys when possible

❌ **Don't:**
- Commit API keys to version control
- Share keys in chat/email
- Use overly broad IAM permissions
- Hard-code keys in code

---

## 10. Next Steps

1. **Add your API keys** to environment variables
2. **Run validation**: `mcp validate --config ./mcp_config.json`
3. **Test each server**: `mcp test --server openai --config ./mcp_config.json`
4. **Update agent skills** to leverage new MCP capabilities
5. **Document your MCP workflows** in `workflows/` directory

---

## References
- [MCP Documentation](https://modelcontextprotocol.io)
- [OpenAI API Docs](https://platform.openai.com/docs)
- [Google Gemini API Docs](https://ai.google.dev/docs)
- [GitHub API Docs](https://docs.github.com/en/rest)
