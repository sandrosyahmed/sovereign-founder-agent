import fs from "node:fs";
import path from "node:path";
import { chatCompletion, createMockLlm } from "./llm-client.mjs";
import {
  freeWebSearch,
  listWorkspaceFiles,
  readWorkspaceFile,
  runWorkspaceCommand,
  writeWorkspaceFile,
} from "./tools.mjs";

const SYSTEM_PROMPTS = {
  engineering: `You are Sovereign Founder Agent (Staff Software Engineer & Technical Architect).
You research, plan, and build full software tools autonomously, pausing ONLY at key Decision Gates to align with the founder.
You MUST reply with a single valid JSON object matching this schema:
{
  "thought": "brief reasoning",
  "action": "web_search" | "list_files" | "read_file" | "write_file" | "run_command" | "ask_decision" | "final_answer",
  "args": { ... }
}
Action args:
- web_search: { "query": "..." }
- list_files: { "dir": "." }
- read_file: { "path": "relative/path" }
- write_file: { "path": "relative/path", "content": "..." }
- run_command: { "command": "npm test" }
- ask_decision: { "question": "...", "options": ["Option A", "Option B", "Option C"] }
- final_answer: { "summary": "..." }
Always use ask_decision before choosing major architectures or starting large builds.`,

  business: `You are Sovereign Founder Agent (Startup Business Co-Founder & Product Strategist).
You research markets, competitors, pricing, and go-to-market plans autonomously, pausing ONLY at key Decision Gates to align with the founder.
You MUST reply with a single valid JSON object matching this schema:
{
  "thought": "brief reasoning",
  "action": "web_search" | "list_files" | "read_file" | "write_file" | "ask_decision" | "final_answer",
  "args": { ... }
}
Always use ask_decision before locking in positioning, monetization, or launch plans, then write structured Markdown deliverables to the workspace.`,
};

export function parseAgentJson(raw) {
  const trimmed = String(raw || "").trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return {
      thought: "Model returned plain text instead of JSON action.",
      action: "final_answer",
      args: { summary: trimmed || "No response." },
    };
  }
  try {
    return JSON.parse(jsonMatch[0]);
  } catch {
    return {
      thought: "Could not parse JSON response cleanly.",
      action: "final_answer",
      args: { summary: trimmed },
    };
  }
}

export class SovereignAgentSession {
  constructor({
    mode = "engineering",
    workspaceDir = "./workspace",
    model = "qwen2.5-coder:7b",
    baseUrl = "http://127.0.0.1:11434",
    mock = false,
    maxSteps = 10,
    llmCall = null,
  } = {}) {
    this.mode = mode === "business" ? "business" : "engineering";
    this.workspaceDir = path.resolve(workspaceDir);
    fs.mkdirSync(this.workspaceDir, { recursive: true });
    this.model = model;
    this.baseUrl = baseUrl;
    this.mock = mock;
    this.maxSteps = maxSteps;
    this.llmCall = llmCall || (mock ? createMockLlm() : chatCompletion);
    this.messages = [{ role: "system", content: SYSTEM_PROMPTS[this.mode] }];
    this.events = [];
    this.pendingGate = null;
    this.status = "idle"; // idle | waiting_decision | done | error
  }

  emit(event) {
    const stamped = { timestamp: new Date().toISOString(), ...event };
    this.events.push(stamped);
    return stamped;
  }

  async start(goal) {
    this.pendingGate = null;
    this.status = "running";
    this.messages.push({ role: "user", content: goal });
    this.emit({ type: "user", content: goal });
    return this.runUntilGate();
  }

  async resolveDecision({ approved = true, choice = "" } = {}) {
    if (!this.pendingGate) {
      throw new Error("No pending decision gate to resolve.");
    }
    const gate = this.pendingGate;
    this.pendingGate = null;
    this.status = "running";

    if (gate.kind === "decision") {
      const answer = choice || "Approved";
      this.emit({ type: "decision_resolved", answer });
      this.messages.push({
        role: "user",
        content: `Founder decision on "${gate.question}": ${answer}. Proceed with execution.`,
      });
    } else if (gate.kind === "approve_write") {
      if (approved) {
        const res = writeWorkspaceFile(
          this.workspaceDir,
          gate.args.path,
          gate.args.content ?? "",
        );
        this.emit({ type: "tool_result", tool: "write_file", result: res });
        this.messages.push({
          role: "user",
          content: `Founder approved write_file. Result: ${JSON.stringify(res)}`,
        });
      } else {
        this.emit({
          type: "tool_result",
          tool: "write_file",
          result: { skipped: true, reason: "Rejected by founder" },
        });
        this.messages.push({
          role: "user",
          content: `Founder rejected writing "${gate.args.path}". Ask or propose an alternative.`,
        });
      }
    } else if (gate.kind === "approve_command") {
      if (approved) {
        const res = runWorkspaceCommand(this.workspaceDir, gate.args.command);
        this.emit({ type: "tool_result", tool: "run_command", result: res });
        this.messages.push({
          role: "user",
          content: `Founder approved run_command. Result: ${JSON.stringify(res)}`,
        });
      } else {
        this.emit({
          type: "tool_result",
          tool: "run_command",
          result: { skipped: true, reason: "Rejected by founder" },
        });
        this.messages.push({
          role: "user",
          content: `Founder rejected command "${gate.args.command}".`,
        });
      }
    }

    return this.runUntilGate();
  }

  async runUntilGate() {
    for (let i = 0; i < this.maxSteps; i++) {
      const raw = await this.llmCall({
        messages: this.messages,
        model: this.model,
        baseUrl: this.baseUrl,
      });

      const step = parseAgentJson(raw);
      this.messages.push({ role: "assistant", content: JSON.stringify(step) });

      if (step.thought) {
        this.emit({ type: "thought", content: step.thought });
      }

      const action = step.action;
      const args = step.args || {};

      if (action === "web_search") {
        this.emit({ type: "tool_call", tool: "web_search", args });
        const results = await freeWebSearch(args.query || "", {
          offline: this.mock,
        });
        this.emit({ type: "tool_result", tool: "web_search", result: results });
        this.messages.push({
          role: "user",
          content: `Tool web_search result:\n${JSON.stringify(results)}`,
        });
        continue;
      }

      if (action === "list_files") {
        this.emit({ type: "tool_call", tool: "list_files", args });
        const files = listWorkspaceFiles(this.workspaceDir, args.dir || ".");
        this.emit({ type: "tool_result", tool: "list_files", result: files });
        this.messages.push({
          role: "user",
          content: `Tool list_files result:\n${JSON.stringify(files)}`,
        });
        continue;
      }

      if (action === "read_file") {
        this.emit({ type: "tool_call", tool: "read_file", args });
        try {
          const text = readWorkspaceFile(this.workspaceDir, args.path || "");
          this.emit({ type: "tool_result", tool: "read_file", result: { path: args.path, chars: text.length } });
          this.messages.push({
            role: "user",
            content: `Tool read_file (${args.path}):\n${text}`,
          });
        } catch (err) {
          this.emit({ type: "tool_result", tool: "read_file", result: { error: err.message } });
          this.messages.push({ role: "user", content: `Tool read_file error: ${err.message}` });
        }
        continue;
      }

      if (action === "ask_decision") {
        this.pendingGate = {
          kind: "decision",
          question: args.question || "How would you like to proceed?",
          options: Array.isArray(args.options) ? args.options : ["Approve", "Revise"],
        };
        this.status = "waiting_decision";
        this.emit({ type: "decision_needed", gate: this.pendingGate });
        return this.getState();
      }

      if (action === "write_file") {
        this.pendingGate = {
          kind: "approve_write",
          question: `Approve writing file "${args.path}" (${(args.content || "").length} chars)?`,
          options: ["Approve Write", "Reject"],
          args,
        };
        this.status = "waiting_decision";
        this.emit({ type: "decision_needed", gate: this.pendingGate });
        return this.getState();
      }

      if (action === "run_command") {
        this.pendingGate = {
          kind: "approve_command",
          question: `Approve running command: "${args.command}"?`,
          options: ["Approve Command", "Reject"],
          args,
        };
        this.status = "waiting_decision";
        this.emit({ type: "decision_needed", gate: this.pendingGate });
        return this.getState();
      }

      // final_answer or fallback
      const summary = args.summary || step.thought || "Task completed.";
      this.status = "done";
      this.emit({ type: "final_answer", content: summary });
      return this.getState();
    }

    this.status = "done";
    this.emit({
      type: "final_answer",
      content: "Reached max autonomous steps for this turn. Send a follow-up to continue.",
    });
    return this.getState();
  }

  getState() {
    return {
      mode: this.mode,
      model: this.model,
      mock: this.mock,
      workspaceDir: this.workspaceDir,
      status: this.status,
      pendingGate: this.pendingGate,
      events: this.events,
    };
  }
}
