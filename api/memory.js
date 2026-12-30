import fs from "node:fs";
import { addMemoryFact, loadMemory } from "../src/memory.mjs";

export default function handler(req, res) {
  const code = process.env.AGENT_PASSCODE || "";
  if (code && req.headers["x-agent-passcode"] !== code) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const ws = "/tmp/sovereign-workspace";
  fs.mkdirSync(ws, { recursive: true });
  if (req.method === "POST") {
    const body = req.body || {};
    return res.status(200).json(addMemoryFact(ws, body.text || "", body.category || "preference"));
  }
  return res.status(200).json(loadMemory(ws));
}
