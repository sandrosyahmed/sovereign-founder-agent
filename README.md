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

## 24/7 Always-Online \$0 Cloud Hosting

Host the Control Center 24/7 (works even when your PC is turned off) using **Hugging Face Spaces (Free Docker)** or **Render Free Tier** paired with a free-tier OpenAI-compatible API (**Groq**, **Google Gemini Free Tier**, or **OpenRouter `:free`**):

### Hugging Face Spaces (Free 24/7 Docker)
1. Create a new **Docker Space** on [huggingface.co/new-space](https://huggingface.co/new-space) and connect this repository (the included `Dockerfile` exposes port `7860` automatically).
2. In **Space Settings → Variables and secrets**, add:
   - `LLM_PRESET` = `groq` (or `gemini` or `openrouter`)
   - `LLM_API_KEY` = your free-tier key (from Groq Console, Google AI Studio, or OpenRouter)
   - `AGENT_PASSCODE` = your private passcode to lock down your public URL

### Render Free Tier (1-Click Blueprint)
1. Connect `sandrosyahmed/sovereign-founder-agent` on [render.com](https://render.com) — `render.yaml` configures a free Docker web service automatically.
2. Set `LLM_API_KEY` in the Render dashboard.

## Run Tests

```bash
npm test
```

## License

MIT
