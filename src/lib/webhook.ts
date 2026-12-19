export interface BuiltWebhook {
  url: string;
  payload: Record<string, unknown>;
}

export function buildWebhookPayload(webhookUrl: string, text: string): BuiltWebhook {
  const lower = webhookUrl.toLowerCase();

  if (
    lower.includes("discord.com/api/webhooks") ||
    lower.includes("discordapp.com/api/webhooks")
  ) {
    return {
      url: webhookUrl,
      payload: {
        content: text.length > 2000 ? text.slice(0, 1997) + "..." : text,
      },
    };
  }

  if (lower.includes("hooks.slack.com")) {
    return {
      url: webhookUrl,
      payload: { text },
    };
  }

  return {
    url: webhookUrl,
    payload: { text },
  };
}