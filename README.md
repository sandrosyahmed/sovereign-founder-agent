# sovereign-founder-agent

**Zero-Credit, Unlimited Local Software Engineering & Business Co-Founder Agent.**

Runs 100% locally with **Ollama** (or any OpenAI-compatible local server like LM Studio / `llama.cpp`) and **free DuckDuckGo web search** — **$0 API credits, no token limits, full privacy**, with **Human-in-the-Loop Decision Gates** so it researches and builds automatically while pausing for your approval on key architectural, business, and write decisions.

## Features (v2.0)

- **Zero AI Credits:** Connects to local Ollama (`http://localhost:11434`, auto-skipping embedding models) or 24/7 free-tier cloud APIs (**Groq**, **Google Gemini**, **OpenRouter `:free`**).
- **Persistent Founder Memory:** Saves your preferences, past approved decisions, and session summaries in `.sovereign/memory.json` and injects them automatically into future runs.
- **Full-Web & GitHub Research:** Free DuckDuckGo `web_search`, SSRF-protected full-page `fetch_url` reader, and `github_search` competitor/repo scanner.
- **GitHub Autopilot (Approval-Gated):** Inspect repositories (`github_list_repos`) and create issues (`github_create_issue`) only after your explicit Decision Gate approval.
- **Visual Diff Viewer, Workspace Explorer & Live SSE Streaming:** Preview exact `+ / -` line diffs inside the Web Control Center (`http://127.0.0.1:4310`) before approving any file write.
- **Phone Control via Telegram Bot (\$0):** Set `TELEGRAM_BOT_TOKEN` + `TELEGRAM_ALLOWED_CHAT_ID` to start tasks and tap inline approval buttons from your phone 24/7.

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
