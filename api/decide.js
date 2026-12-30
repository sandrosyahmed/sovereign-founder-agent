import { SovereignAgentSession } from "../src/agent.mjs";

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
    if (!body.snapshot) {
      return res.status(400).json({ error: "Missing session snapshot." });
    }
    const session = SovereignAgentSession.fromSnapshot({
      ...body.snapshot,
      workspaceDir: "/tmp/sovereign-workspace",
    });
    const state = await session.resolveDecision({
      approved: body.approved !== false,
      choice: body.choice || "",
    });
    res.status(200).json(state);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
}
