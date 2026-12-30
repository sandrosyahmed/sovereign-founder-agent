import { SovereignAgentSession } from "../src/agent.mjs";
import { resolveProviderConfig } from "../src/llm-client.mjs";

function isAuthorized(req) {
  const code = process.env.AGENT_PASSCODE || "";
  if (!code) return true;
  return req.headers["x-agent-passcode"] === code;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!isAuthorized(req)) return res.status(401).json({ error: "Invalid or missing AGENT_PASSCODE." });

  try {
    const body = req.body || {};
    const cfg = resolveProviderConfig();
    const useMock = Boolean(body.mock) || (cfg.provider === "openai-compat" && !cfg.hasApiKey) || cfg.provider === "ollama";

    const session = new SovereignAgentSession({
      mode: body.mode || "engineering",
      workspaceDir: "/tmp/sovereign-workspace",
      model: body.model || cfg.model,
      baseUrl: cfg.baseUrl,
      mock: useMock,
    });
    const state = await session.start(body.goal || "Build a new software tool");
    res.status(200).json(state);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
}
