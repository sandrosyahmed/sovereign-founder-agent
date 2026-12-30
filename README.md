# sovereign-founder-agent

**Zero-Credit, Unlimited Local Software Engineering & Business Co-Founder Agent.**

Runs 100% locally with **Ollama** (or any OpenAI-compatible local server like LM Studio / `llama.cpp`) and **free DuckDuckGo web search** — **$0 API credits, no token limits, full privacy**, with **Human-in-the-Loop Decision Gates** so it researches and builds automatically while pausing for your approval on key architectural, business, and write decisions.

## Features

- **Zero AI Credits:** Connects to local Ollama (`http://localhost:11434`) — recommended models: `qwen2.5-coder:7b` (engineering) and `deepseek-r1:8b` / `llama3.2` (business strategy). Includes an offline `--mock` mode so you can test the full workflow before installing Ollama.
- **Autonomous Research & Build Tools:**
  - `web_search` — Free DuckDuckGo search (no API key required)
  - `list_files`, `read_file`, `write_file` — Sandboxed strictly inside your chosen project folder
  - `run_command` — Runs builds/tests inside the workspace (requires your approval)
- **Human-in-the-Loop Decision Gates:** Pauses before big architecture choices, pricing/GTM strategies, file writes, or shell commands and presents clear options so **you stay in control**.
- **Two Built-in Modes:**
  - **Engineering Mode** — Research → Architecture Decision Gate → Scaffold & Build → Test
  - **Business Mode** — Market Research → Positioning & Pricing Decision Gate → PRD & Launch Plan
- **Both CLI & Local Web Control Center (`http://localhost:4310`)**

## One-Command Local Setup (Zero Credits)

1. Install [Ollama](https://ollama.com/download) and pull a coding model:
   ```bash
   ollama pull qwen2.5-coder:7b
   ```
2. Verify your setup:
   ```bash
   npm run doctor
   ```
3. Launch the **Local Web Control Center**:
   ```bash
   npm start
   # Open http://localhost:4310
   ```
4. Or run the **Interactive Terminal CLI**:
   ```bash
   node ./bin/agent.mjs start --mode engineering --workspace ./my-app
   # Try offline demo mode without Ollama:
   node ./bin/agent.mjs start --mode engineering --workspace ./demo-app --mock
   ```

## Run Tests

```bash
npm test
```

## License

MIT
