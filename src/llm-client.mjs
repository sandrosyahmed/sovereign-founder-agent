export const FREE_CLOUD_PRESETS = {
  groq: {
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
  },
  gemini: {
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash",
  },
  openrouter: {
    baseUrl: "https://openrouter.ai/api/v1",
    model: "meta-llama/llama-3.3-70b-instruct:free",
  },
};

const DEFAULT_BASE_URL = process.env.LLM_BASE_URL || "http://127.0.0.1:11434";
const DEFAULT_MODEL = process.env.LLM_MODEL || "qwen2.5-coder:7b";

export function isEmbeddingModel(name = "") {
  return /embed|bge-|e5-|minilm/i.test(name);
}

export function pickDefaultChatModel(models = [], fallback = DEFAULT_MODEL) {
  const chatModels = models.filter((m) => !isEmbeddingModel(m));
  return chatModels[0] || fallback;
}

export function resolveProviderConfig() {
  const apiKey = process.env.LLM_API_KEY || "";
  const presetKey = (process.env.LLM_PRESET || "").toLowerCase();
  const preset = FREE_CLOUD_PRESETS[presetKey];

  if (apiKey || process.env.LLM_PROVIDER === "openai-compat" || preset) {
    return {
      provider: "openai-compat",
      baseUrl: process.env.LLM_BASE_URL || preset?.baseUrl || FREE_CLOUD_PRESETS.groq.baseUrl,
      model: process.env.LLM_MODEL || preset?.model || FREE_CLOUD_PRESETS.groq.model,
      hasApiKey: Boolean(apiKey),
    };
  }

  return {
    provider: "ollama",
    baseUrl: DEFAULT_BASE_URL,
    model: DEFAULT_MODEL,
    hasApiKey: false,
  };
}

export async function checkLlmHealth(baseUrl = DEFAULT_BASE_URL) {
  const cfg = resolveProviderConfig();
  if (cfg.provider === "openai-compat") {
    return {
      ok: cfg.hasApiKey,
      provider: "openai-compat",
      baseUrl: cfg.baseUrl,
      models: [cfg.model],
      defaultChatModel: cfg.model,
      error: cfg.hasApiKey ? null : "Set LLM_API_KEY for 24/7 free-tier cloud inference.",
    };
  }

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/tags`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      return {
        ok: false,
        provider: "ollama",
        baseUrl,
        models: [],
        defaultChatModel: DEFAULT_MODEL,
        error: `HTTP ${res.status}`,
      };
    }
    const data = await res.json();
    const models = Array.isArray(data.models) ? data.models.map((m) => m.name) : [];
    const chatModels = models.filter((m) => !isEmbeddingModel(m));
    return {
      ok: true,
      provider: "ollama",
      baseUrl,
      models: chatModels.length > 0 ? chatModels : models,
      defaultChatModel: pickDefaultChatModel(models, DEFAULT_MODEL),
    };
  } catch (err) {
    return {
      ok: false,
      provider: "ollama",
      baseUrl,
      models: [],
      defaultChatModel: DEFAULT_MODEL,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function chatCompletion({
  messages,
  model = DEFAULT_MODEL,
  baseUrl = DEFAULT_BASE_URL,
  temperature = 0.2,
  provider = null,
  apiKey = process.env.LLM_API_KEY || "",
}) {
  const cfg = resolveProviderConfig();
  const activeProvider = provider || cfg.provider;
  const activeBaseUrl = (baseUrl || cfg.baseUrl).replace(/\/$/, "");
  const activeModel = model || cfg.model;

  if (activeProvider === "openai-compat") {
    const endpoint = `${activeBaseUrl}/chat/completions`;
    const headers = { "Content-Type": "application/json" };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: activeModel,
        messages,
        temperature,
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Cloud LLM error (${res.status}): ${text.slice(0, 200)}`);
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? "";
  }

  const endpoint = `${activeBaseUrl}/api/chat`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: activeModel,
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
  return async ({ messages }) => {
    const assistantTurns = messages.filter((m) => m.role === "assistant").length;
    const step = assistantTurns + 1;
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
          "Completed research, aligned on your decision gate, and created the deliverable in your workspace. Click 'Publish to GitHub' (with GITHUB_TOKEN set) to push it straight to a GitHub repo!",
      },
    });
  };
}
