import { checkLlmHealth } from "../src/llm-client.mjs";

export default async function handler(_req, res) {
  const llm = await checkLlmHealth();
  res.status(200).json({
    llm,
    passcodeRequired: Boolean(process.env.AGENT_PASSCODE),
    telegramEnabled: Boolean(
      process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_ALLOWED_CHAT_ID,
    ),
    githubTokenConfigured: Boolean(process.env.GITHUB_TOKEN),
    defaultWorkspace: "/tmp/sovereign-workspace",
  });
}
