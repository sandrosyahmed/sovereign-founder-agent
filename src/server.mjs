import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SovereignAgentSession } from "./agent.mjs";
import { checkLlmHealth } from "./llm-client.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_HTML = path.resolve(__dirname, "../public/index.html");

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

export function startControlCenter({ port = 4310, defaultWorkspace = "./agent-workspace" } = {}) {
  let activeSession = null;

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://127.0.0.1:${port}`);

      if (req.method === "GET" && url.pathname === "/") {
        const html = fs.readFileSync(PUBLIC_HTML, "utf8");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(html);
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/health") {
        const llm = await checkLlmHealth();
        sendJson(res, 200, { llm, defaultWorkspace: path.resolve(defaultWorkspace) });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/state") {
        sendJson(res, 200, activeSession ? activeSession.getState() : { status: "idle", events: [] });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/start") {
        const body = await readBody(req);
        activeSession = new SovereignAgentSession({
          mode: body.mode || "engineering",
          workspaceDir: body.workspaceDir || defaultWorkspace,
          model: body.model || "qwen2.5-coder:7b",
          mock: Boolean(body.mock),
        });
        const state = await activeSession.start(body.goal || "Build a new software tool");
        sendJson(res, 200, state);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/decide") {
        if (!activeSession) {
          sendJson(res, 400, { error: "No active session." });
          return;
        }
        const body = await readBody(req);
        const state = await activeSession.resolveDecision({
          approved: body.approved !== false,
          choice: body.choice || "",
        });
        sendJson(res, 200, state);
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  });

  server.listen(port, "127.0.0.1", () => {
    console.log(`\nSovereign Founder Agent Control Center running at http://127.0.0.1:${port}`);
    console.log(`Default workspace: ${path.resolve(defaultWorkspace)}\n`);
  });

  return server;
}
