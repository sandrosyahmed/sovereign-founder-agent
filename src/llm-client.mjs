const DEFAULT_BASE_URL = process.env.LLM_BASE_URL || "http://127.0.0.1:11434";
const DEFAULT_MODEL = process.env.LLM_MODEL || "qwen2.5-coder:7b";

export async function checkLlmHealth(baseUrl = DEFAULT_BASE_URL) {
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/tags`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      return { ok: false, baseUrl, models: [], error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const models = Array.isArray(data.models) ? data.models.map((m) => m.name) : [];
    return { ok: true, baseUrl, models };
  } catch (err) {
    return {
      ok: false,
      baseUrl,
      models: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function chatCompletion({
  messages,
  model = DEFAULT_MODEL,
  baseUrl = DEFAULT_BASE_URL,
  temperature = 0.2,
}) {
  const endpoint = `${baseUrl.replace(/\/$/, "")}/api/chat`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      format: "json",
      options: { temperature },
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Local LLM error (${res.status}): ${text.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.message?.content ?? "";
}

export function createMockLlm() {
  let step = 0;
  return async ({ messages }) => {
    step += 1;
    const userGoal =
      messages.find((m) => m.role === "user")?.content ?? "Build a new tool";
    const isBusiness = messages[0]?.content?.includes("Business Co-Founder");

    if (step === 1) {
      return JSON.stringify({
        thought: "Let me research the problem space and check existing workspace files first.",
        action: "web_search",
        args: { query: userGoal.slice(0, 80) },
      });
    }

    if (step === 2) {
      return JSON.stringify({
        thought: "Before building, I should pause at a Decision Gate so the founder picks the direction.",
        action: "ask_decision",
        args: {
          question: isBusiness
            ? "Which monetization & launch strategy should we execute?"
            : "Which architecture should we scaffold for this project?",
          options: isBusiness
            ? [
                "Open-Core CLI + Paid Cloud Dashboard ($29/mo)",
                "B2B Self-Hosted License ($199/team)",
                "Free OSS Growth Tool + Consulting Funnel",
              ]
            : [
                "Zero-Dependency Node.js ESM + Static Web UI (Fastest)",
                "TypeScript API + SQLite Persistence",
                "CLI-Only Developer Utility",
              ],
        },
      });
    }

    if (step === 3) {
      const targetFile = isBusiness ? "BUSINESS_PLAN.md" : "PROJECT_SPEC.md";
      const lastUserChoice = messages[messages.length - 1]?.content ?? "Option 1";
      return JSON.stringify({
        thought: `The founder selected "${lastUserChoice}". I will write ${targetFile} inside the workspace.`,
        action: "write_file",
        args: {
          path: targetFile,
          content: `# ${isBusiness ? "Business & Launch Plan" : "Engineering Spec"}\n\n## Goal\n${userGoal}\n\n## Approved Decision\n${lastUserChoice}\n\n## Next Milestones\n1. Validate core workflow with 5 early users\n2. Ship v1.0 with automated tests\n3. Publish release & collect feedback\n`,
        },
      });
    }

    return JSON.stringify({
      thought: "All approved deliverables are written to the workspace.",
      action: "final_answer",
      args: {
        summary:
          "Completed research, aligned on your decision gate, and created the initial deliverable in your workspace. Ready for the next milestone whenever you are!",
      },
    });
  };
}
