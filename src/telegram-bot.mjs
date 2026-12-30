import { SovereignAgentSession } from "./agent.mjs";
import { resolveProviderConfig } from "./llm-client.mjs";

export function startTelegramBridge({
  token = process.env.TELEGRAM_BOT_TOKEN || "",
  allowedChatId = process.env.TELEGRAM_ALLOWED_CHAT_ID || "",
  workspaceDir = process.env.AGENT_WORKSPACE || "./agent-workspace",
} = {}) {
  if (!token || !allowedChatId) {
    return null;
  }

  const apiBase = `https://api.telegram.org/bot${token}`;
  let offset = 0;
  let activeSession = null;
  let stopped = false;

  async function tgCall(method, payload) {
    const res = await fetch(`${apiBase}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  async function sendState(chatId, state) {
    if (state.pendingGate) {
      const g = state.pendingGate;
      const keyboard = g.options.map((opt, idx) => [
        { text: opt, callback_data: `decide:${idx}` },
      ]);
      await tgCall("sendMessage", {
        chat_id: chatId,
        text: `Decision Gate:\n${g.question}`,
        reply_markup: { inline_keyboard: keyboard },
      });
    } else if (state.status === "done") {
      const last = [...state.events].reverse().find((e) => e.type === "final_answer");
      await tgCall("sendMessage", {
        chat_id: chatId,
        text: `Completed:\n${last?.content || "Done."}`,
      });
    }
  }

  async function poll() {
    while (!stopped) {
      try {
        const res = await fetch(`${apiBase}/getUpdates?timeout=25&offset=${offset}`, {
          signal: AbortSignal.timeout(30_000),
        });
        const data = await res.json();
        for (const update of data.result || []) {
          offset = update.update_id + 1;

          const msg = update.message;
          const cb = update.callback_query;
          const chatId = String(msg?.chat?.id || cb?.message?.chat?.id || "");
          if (chatId !== String(allowedChatId)) continue;

          if (cb && activeSession?.pendingGate) {
            const idx = Number(String(cb.data || "").replace("decide:", ""));
            const chosen = activeSession.pendingGate.options[idx] || "Approve";
            await tgCall("answerCallbackQuery", { callback_query_id: cb.id, text: `Selected: ${chosen}` });
            const state = await activeSession.resolveDecision({
              approved: chosen !== "Reject",
              choice: chosen,
            });
            await sendState(chatId, state);
            continue;
          }

          const text = (msg?.text || "").trim();
          if (!text) continue;
          const mode = text.startsWith("/biz") ? "business" : "engineering";
          const goal = text.replace(/^\/(eng|biz|start)\s*/i, "").trim();
          if (!goal) {
            await tgCall("sendMessage", {
              chat_id: chatId,
              text: "Send /eng <goal> or /biz <goal> to start your Sovereign Founder Agent.",
            });
            continue;
          }

          const cfg = resolveProviderConfig();
          activeSession = new SovereignAgentSession({
            mode,
            workspaceDir,
            model: cfg.model,
            baseUrl: cfg.baseUrl,
            mock: cfg.provider === "openai-compat" ? !cfg.hasApiKey : false,
          });
          await tgCall("sendMessage", {
            chat_id: chatId,
            text: `Starting [${mode.toUpperCase()}] research & build...`,
          });
          const state = await activeSession.start(goal);
          await sendState(chatId, state);
        }
      } catch {
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  void poll();
  console.log("Telegram Phone Bridge: ENABLED (locked to TELEGRAM_ALLOWED_CHAT_ID)");
  return {
    stop() {
      stopped = true;
    },
  };
}
