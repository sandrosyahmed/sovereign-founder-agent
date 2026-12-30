import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SovereignAgentSession } from "./agent.mjs";
import { checkLlmHealth, resolveProviderConfig } from "./llm-client.mjs";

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

export function startControlCenter({
  port = Number(process.env.PORT || (process.env.SPACE_ID ? 7860 : 4310)),
  host = process.env.PORT || process.env.SPACE_ID ? "0.0.0.0" : "127.0.0.1",
  defaultWorkspace = process.env.AGENT_WORKSPACE || "./agent-workspace",
} = {}) {
  const requiredPasscode = process.env.AGENT_PASSCODE || "";
  let activeSession = null;

  const isAuthorized = (req) => {
    if (!requiredPasscode) return true;
    return req.headers["x-agent-passcode"] === requiredPasscode;
  };

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${host}:${port}`);

      if (req.method === "GET" && url.pathname === "/") {
        const html = fs.readFileSync(PUBLIC_HTML, "utf8");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(html);
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/health") {
        const llm = await checkLlmHealth();
        sendJson(res, 200, {
          llm,
          passcodeRequired: Boolean(requiredPasscode),
          defaultWorkspace: path.resolve(defaultWorkspace),
        });
        return;
      }

      if (url.pathname.startsWith("/api/") && !isAuthorized(req)) {
        sendJson(res, 401, { error: "Invalid or missing AGENT_PASSCODE." });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/state") {
        sendJson(res, 200, activeSession ? activeSession.getState() : { status: "idle", events: [] });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/start") {
        const body = await readBody(req);
        const cfg = resolveProviderConfig();
        activeSession = new SovereignAgentSession({
          mode: body.mode || "engineering",
          workspaceDir: body.workspaceDir || defaultWorkspace,
          model: body.model || cfg.model,
          baseUrl: cfg.baseUrl,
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

  server.listen(port, host, () => {
    console.log(`\nSovereign Founder Agent Control Center running at http://${host}:${port}`);
    console.log(`Default workspace: ${path.resolve(defaultWorkspace)}`);
    if (requiredPasscode) console.log("Passcode protection: ENABLED (AGENT_PASSCODE)");
    console.log("");
  });

  return server;
}
