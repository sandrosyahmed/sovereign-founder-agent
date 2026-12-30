#!/usr/bin/env node
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { checkLlmHealth } from "../src/llm-client.mjs";
import { SovereignAgentSession } from "../src/agent.mjs";
import { startControlCenter } from "../src/server.mjs";

const args = process.argv.slice(2);
const cmd = args[0] || "help";

function getFlag(name, fallback) {
  const idx = args.indexOf(name);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

if (cmd === "help" || cmd === "--help" || cmd === "-h") {
  console.log(`sovereign-founder-agent — Zero-Credit Local Engineering & Business Co-Founder

Usage:
  sovereign-agent doctor
  sovereign-agent ui [--port 4310] [--workspace ./agent-workspace]
  sovereign-agent start [--mode engineering|business] [--workspace ./my-app] [--model qwen2.5-coder:7b] [--mock]
`);
  process.exit(0);
}

if (cmd === "doctor") {
  const health = await checkLlmHealth();
  console.log("\nSovereign Founder Agent — Doctor");
  console.log("================================");
  console.log(`Ollama Endpoint : ${health.baseUrl}`);
  if (health.ok) {
    console.log(`Status          : ONLINE ($0 credit local inference ready)`);
    console.log(
      `Local Models    : ${health.models.length > 0 ? health.models.join(", ") : "(none pulled yet — run: ollama pull qwen2.5-coder:7b)"}`,
    );
  } else {
    console.log(`Status          : OFFLINE (${health.error})`);
    console.log("Setup Guide     : Install Ollama (https://ollama.com/download) then run:");
    console.log("                  ollama pull qwen2.5-coder:7b");
    console.log("Tip             : You can still run offline demo mode with --mock.");
  }
  console.log("");
  process.exit(0);
}

if (cmd === "ui") {
  const port = Number(getFlag("--port", "4310"));
  const defaultWorkspace = getFlag("--workspace", "./agent-workspace");
  startControlCenter({ port, defaultWorkspace });
} else if (cmd === "start") {
  const mode = getFlag("--mode", "engineering");
  const workspaceDir = getFlag("--workspace", "./agent-workspace");
  const model = getFlag("--model", "qwen2.5-coder:7b");
  const mock = args.includes("--mock");

  const rl = readline.createInterface({ input, output });
  const goal = await rl.question(`\n[${mode.toUpperCase()}] What should we research & build? `);

  const session = new SovereignAgentSession({ mode, workspaceDir, model, mock });
  let state = await session.start(goal);

  let printed = 0;
  const printNewEvents = (events) => {
    for (let i = printed; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === "thought") console.log(`\n[THOUGHT] ${ev.content}`);
      if (ev.type === "tool_call") console.log(`[TOOL] ${ev.tool}(${JSON.stringify(ev.args)})`);
      if (ev.type === "final_answer") console.log(`\n[DONE] ${ev.content}\n`);
    }
    printed = events.length;
  };

  printNewEvents(state.events);

  while (state.pendingGate) {
    const g = state.pendingGate;
    console.log(`\n=== DECISION GATE ===`);
    console.log(g.question);
    g.options.forEach((o, i) => console.log(`  ${i + 1}. ${o}`));
    const ans = (await rl.question("Choose option number (or custom instruction): ")).trim();
    const num = Number(ans);
    const chosen =
      Number.isInteger(num) && num >= 1 && num <= g.options.length
        ? g.options[num - 1]
        : ans || g.options[0];

    state = await session.resolveDecision({
      approved: chosen !== "Reject",
      choice: chosen,
    });
    printNewEvents(state.events);
  }

  rl.close();
} else {
  console.error(`Unknown command: ${cmd}`);
  process.exit(1);
}
