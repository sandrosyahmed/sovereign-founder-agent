import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SovereignAgentSession } from "./agent.mjs";
import { checkLlmHealth, resolveProviderConfig } from "./llm-client.mjs";
import { addMemoryFact, loadMemory } from "./memory.mjs";
import { listWorkspaceFiles } from "./tools.mjs";
import { publishFilesToGitHub } from "./github-tool.mjs";
import { publishFilesToGitHub } from "./github-tool.mjs";
import { startTelegramBridge } from "./telegram-bot.mjs";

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
  const resolvedDefaultWs = path.resolve(defaultWorkspace);
  fs.mkdirSync(resolvedDefaultWs, { recursive: true });

  let activeSession = null;
  const sseClients = new Set();

  const broadcastState = (state) => {
    const payload = `data: ${JSON.stringify(state)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  };

  const isAuthorized = (req, url) => {
    if (!requiredPasscode) return true;
    return (
      req.headers["x-agent-passcode"] === requiredPasscode ||
      url.searchParams.get("passcode") === requiredPasscode
    );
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
          telegramEnabled: Boolean(
            process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_ALLOWED_CHAT_ID,
          ),
          githubTokenConfigured: Boolean(process.env.GITHUB_TOKEN),
          defaultWorkspace: resolvedDefaultWs,
        });
        return;
      }

      if (url.pathname.startsWith("/api/") && !isAuthorized(req, url)) {
        sendJson(res, 401, { error: "Invalid or missing AGENT_PASSCODE." });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/stream") {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        sseClients.add(res);
        if (activeSession) {
          res.write(`data: ${JSON.stringify(activeSession.getState())}\n\n`);
        }
        req.on("close", () => sseClients.delete(res));
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/files") {
        const ws = activeSession?.workspaceDir || resolvedDefaultWs;
        sendJson(res, 200, { workspaceDir: ws, files: listWorkspaceFiles(ws) });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/memory") {
        const ws = activeSession?.workspaceDir || resolvedDefaultWs;
        sendJson(res, 200, loadMemory(ws));
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/memory") {
        const body = await readBody(req);
        const ws = activeSession?.workspaceDir || resolvedDefaultWs;
        const updated = addMemoryFact(ws, body.text || "", body.category || "preference");
        sendJson(res, 200, updated);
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
          workspaceDir: body.workspaceDir || resolvedDefaultWs,
          model: body.model || cfg.model,
          baseUrl: cfg.baseUrl,
          mock: Boolean(body.mock),
          onEvent: (_ev, state) => broadcastState(state),
        });
        const state = await activeSession.start(body.goal || "Build a new software tool");
        broadcastState(state);
        sendJson(res, 200, state);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/publish") {
        const body = await readBody(req);
        const ws = activeSession?.workspaceDir || resolvedDefaultWs;
        let files = Array.isArray(body.files) ? body.files : [];
        if (files.length === 0) {
          files = listWorkspaceFiles(ws)
            .filter((f) => !f.endsWith("/"))
            .map((name) => ({ path: name, content: fs.readFileSync(path.join(ws, name), "utf8") }));
        }
        const result = await publishFilesToGitHub({
          repoName: body.repoName,
          description: body.description,
          files,
        });
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/publish") {
        const body = await readBody(req);
        const ws = activeSession?.workspaceDir || resolvedDefaultWs;
        let files = Array.isArray(body.files) ? body.files : [];
        if (files.length === 0) {
          files = listWorkspaceFiles(ws)
            .filter((f) => !f.endsWith("/"))
            .map((name) => ({ path: name, content: fs.readFileSync(path.join(ws, name), "utf8") }));
        }
        const result = await publishFilesToGitHub({
          repoName: body.repoName,
          description: body.description,
          files,
        });
        sendJson(res, 200, result);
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
        broadcastState(state);
        sendJson(res, 200, state);
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  });

  startTelegramBridge({ workspaceDir: resolvedDefaultWs });

  server.listen(port, host, () => {
    console.log(`\nSovereign Founder Agent v2 Control Center running at http://${host}:${port}`);
    console.log(`Default workspace: ${resolvedDefaultWs}`);
    if (requiredPasscode) console.log("Passcode protection: ENABLED (AGENT_PASSCODE)");
    console.log("");
  });

  return server;
}
