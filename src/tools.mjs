import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

export function resolveSafePath(workspaceDir, relativePath) {
  const root = path.resolve(workspaceDir);
  const resolved = path.resolve(root, relativePath || ".");
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error(`Security block: path "${relativePath}" escapes workspace "${root}".`);
  }
  return resolved;
}

export function listWorkspaceFiles(workspaceDir, subDir = ".") {
  const target = resolveSafePath(workspaceDir, subDir);
  if (!fs.existsSync(target)) return [];
  const entries = fs.readdirSync(target, { withFileTypes: true });
  return entries
    .filter((e) => e.name !== ".git" && e.name !== "node_modules")
    .map((e) => (e.isDirectory() ? `${e.name}/` : e.name));
}

export function readWorkspaceFile(workspaceDir, relativePath) {
  const target = resolveSafePath(workspaceDir, relativePath);
  if (!fs.existsSync(target)) {
    throw new Error(`File not found: ${relativePath}`);
  }
  const content = fs.readFileSync(target, "utf8");
  return content.length > 12_000 ? `${content.slice(0, 12_000)}\n...[truncated]` : content;
}

export function writeWorkspaceFile(workspaceDir, relativePath, content) {
  const target = resolveSafePath(workspaceDir, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, "utf8");
  return { written: relativePath, bytes: Buffer.byteLength(content, "utf8") };
}

export function runWorkspaceCommand(workspaceDir, command) {
  const root = path.resolve(workspaceDir);
  fs.mkdirSync(root, { recursive: true });
  try {
    const out = execSync(command, {
      cwd: root,
      encoding: "utf8",
      timeout: 30_000,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { ok: true, output: out.slice(0, 6000) };
  } catch (err) {
    return {
      ok: false,
      output: `${err.stdout || ""}\n${err.stderr || err.message}`.trim().slice(0, 6000),
    };
  }
}

export async function freeWebSearch(query, { offline = false } = {}) {
  if (offline) {
    return [
      {
        title: `Offline Research Summary for "${query}"`,
        url: "https://duckduckgo.com",
        snippet:
          "Running in offline/mock mode. Connect local Ollama + internet access for live DuckDuckGo research results.",
      },
    ];
  }

  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url, {
      headers: { "User-Agent": "sovereign-founder-agent/1.0" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const results = [];

    if (data.AbstractText) {
      results.push({
        title: data.Heading || query,
        url: data.AbstractURL || "https://duckduckgo.com",
        snippet: data.AbstractText,
      });
    }

    for (const topic of (data.RelatedTopics || []).slice(0, 5)) {
      if (topic?.Text && topic?.FirstURL) {
        results.push({
          title: topic.Text.split(" - ")[0].slice(0, 80),
          url: topic.FirstURL,
          snippet: topic.Text,
        });
      }
    }

    if (results.length === 0) {
      results.push({
        title: `Search completed for "${query}"`,
        url: `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
        snippet: "No instant abstract returned; refine query or inspect specific docs.",
      });
    }
    return results;
  } catch (err) {
    return [
      {
        title: "Search unavailable",
        url: "",
        snippet: `Web search fallback (${err instanceof Error ? err.message : String(err)}).`,
      },
    ];
  }
}
