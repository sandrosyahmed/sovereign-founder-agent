import fs from "node:fs";
import path from "node:path";

const STORE_DIR = ".sovereign";
const MEMORY_FILE = "memory.json";

function getStorePath(workspaceDir) {
  return path.join(path.resolve(workspaceDir), STORE_DIR, MEMORY_FILE);
}

export function loadMemory(workspaceDir) {
  const file = getStorePath(workspaceDir);
  if (!fs.existsSync(file)) {
    return { facts: [], decisions: [], sessions: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return {
      facts: Array.isArray(parsed.facts) ? parsed.facts : [],
      decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  } catch {
    return { facts: [], decisions: [], sessions: [] };
  }
}

export function saveMemory(workspaceDir, memory) {
  const file = getStorePath(workspaceDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(memory, null, 2), "utf8");
  return memory;
}

export function addMemoryFact(workspaceDir, text, category = "general") {
  const mem = loadMemory(workspaceDir);
  const entry = {
    id: `fact_${Date.now()}`,
    category,
    text: String(text).trim(),
    createdAt: new Date().toISOString(),
  };
  if (entry.text) {
    mem.facts = [entry, ...mem.facts].slice(0, 50);
    saveMemory(workspaceDir, mem);
  }
  return mem;
}

export function recordDecision(workspaceDir, question, answer, mode = "engineering") {
  const mem = loadMemory(workspaceDir);
  mem.decisions = [
    {
      id: `dec_${Date.now()}`,
      mode,
      question,
      answer,
      createdAt: new Date().toISOString(),
    },
    ...mem.decisions,
  ].slice(0, 40);
  saveMemory(workspaceDir, mem);
  return mem;
}

export function recordSessionSummary(workspaceDir, { mode, goal, summary }) {
  const mem = loadMemory(workspaceDir);
  mem.sessions = [
    {
      id: `sess_${Date.now()}`,
      mode,
      goal,
      summary,
      createdAt: new Date().toISOString(),
    },
    ...mem.sessions,
  ].slice(0, 20);
  saveMemory(workspaceDir, mem);
  return mem;
}

export function formatMemoryForPrompt(workspaceDir) {
  const mem = loadMemory(workspaceDir);
  const sections = [];

  if (mem.facts.length > 0) {
    sections.push(
      "Saved Founder Preferences & Business Context:\n" +
        mem.facts.slice(0, 12).map((f) => `- [${f.category}] ${f.text}`).join("\n"),
    );
  }
  if (mem.decisions.length > 0) {
    sections.push(
      "Recent Approved Decisions:\n" +
        mem.decisions.slice(0, 8).map((d) => `- (${d.mode}) ${d.question} -> ${d.answer}`).join("\n"),
    );
  }
  if (mem.sessions.length > 0) {
    sections.push(
      "Recent Completed Sessions:\n" +
        mem.sessions.slice(0, 5).map((s) => `- ${s.goal}: ${s.summary}`).join("\n"),
    );
  }

  return sections.join("\n\n");
}
