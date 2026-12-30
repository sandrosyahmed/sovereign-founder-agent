import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SovereignAgentSession } from "../src/agent.mjs";
import {
  FREE_CLOUD_PRESETS,
  isEmbeddingModel,
  pickDefaultChatModel,
} from "../src/llm-client.mjs";
import { resolveSafePath } from "../src/tools.mjs";

test("filters embedding models when picking default Ollama chat model", () => {
  assert.equal(isEmbeddingModel("nomic-embed-text:latest"), true);
  assert.equal(isEmbeddingModel("qwen2.5:3b"), false);
  assert.equal(
    pickDefaultChatModel(["nomic-embed-text:latest", "qwen2.5:3b"]),
    "qwen2.5:3b",
  );
  assert.ok(FREE_CLOUD_PRESETS.groq.baseUrl.includes("groq.com"));
  assert.ok(FREE_CLOUD_PRESETS.gemini.baseUrl.includes("googleapis.com"));
});

test("resolveSafePath blocks path traversal outside workspace", () => {
  const ws = path.join(os.tmpdir(), "sovereign-sandbox-check");
  assert.throws(() => resolveSafePath(ws, "../outside.txt"), /Security block/);
  assert.ok(resolveSafePath(ws, "src/index.mjs").startsWith(path.resolve(ws)));
});

test("engineering mode researches, pauses at Decision Gate, and writes approved spec", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sovereign-eng-"));
  const session = new SovereignAgentSession({
    mode: "engineering",
    workspaceDir: tmpDir,
    mock: true,
  });

  const s1 = await session.start("Build a local invoice tracker CLI");
  assert.equal(s1.status, "waiting_decision");
  assert.equal(s1.pendingGate.kind, "decision");
  assert.ok(s1.events.some((e) => e.type === "tool_call" && e.tool === "web_search"));

  const s2 = await session.resolveDecision({
    approved: true,
    choice: s1.pendingGate.options[0],
  });
  assert.equal(s2.status, "waiting_decision");
  assert.equal(s2.pendingGate.kind, "approve_write");

  const s3 = await session.resolveDecision({ approved: true, choice: "Approve Write" });
  assert.equal(s3.status, "done");
  assert.ok(fs.existsSync(path.join(tmpDir, "PROJECT_SPEC.md")));

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("business mode writes BUSINESS_PLAN.md after founder decision approval", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sovereign-biz-"));
  const session = new SovereignAgentSession({
    mode: "business",
    workspaceDir: tmpDir,
    mock: true,
  });

  const s1 = await session.start("Launch a B2B ERP automation SaaS");
  assert.equal(s1.pendingGate.kind, "decision");

  const s2 = await session.resolveDecision({
    approved: true,
    choice: "B2B Self-Hosted License ($199/team)",
  });
  assert.equal(s2.pendingGate.kind, "approve_write");

  const s3 = await session.resolveDecision({ approved: true });
  assert.equal(s3.status, "done");
  const plan = fs.readFileSync(path.join(tmpDir, "BUSINESS_PLAN.md"), "utf8");
  assert.ok(plan.includes("B2B Self-Hosted License"));

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
