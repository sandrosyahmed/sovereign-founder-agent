import fs from "node:fs";
import { listWorkspaceFiles } from "../src/tools.mjs";

export default function handler(req, res) {
  const code = process.env.AGENT_PASSCODE || "";
  if (code && req.headers["x-agent-passcode"] !== code) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const ws = "/tmp/sovereign-workspace";
  fs.mkdirSync(ws, { recursive: true });
  res.status(200).json({ workspaceDir: ws, files: listWorkspaceFiles(ws) });
}
