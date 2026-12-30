import fs from "node:fs";
import path from "node:path";
import { publishFilesToGitHub } from "../src/github-tool.mjs";
import { listWorkspaceFiles } from "../src/tools.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const code = process.env.AGENT_PASSCODE || "";
  if (code && req.headers["x-agent-passcode"] !== code) {
    return res.status(401).json({ error: "Invalid or missing AGENT_PASSCODE." });
  }

  try {
    const body = req.body || {};
    const ws = "/tmp/sovereign-workspace";
    fs.mkdirSync(ws, { recursive: true });

    let files = Array.isArray(body.files) ? body.files : [];
    if (files.length === 0) {
      const names = listWorkspaceFiles(ws).filter((f) => !f.endsWith("/"));
      files = names.map((name) => ({
        path: name,
        content: fs.readFileSync(path.join(ws, name), "utf8"),
      }));
    }
    if (files.length === 0) {
      return res.status(400).json({ error: "No files in workspace yet. Run the agent and approve a file write first." });
    }

    const result = await publishFilesToGitHub({
      repoName: body.repoName || `sovereign-project-${Date.now().toString().slice(-4)}`,
      description: body.description || "Built with Sovereign Founder Agent",
      files,
    });
    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
}
