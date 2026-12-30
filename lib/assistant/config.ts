export function isAssistantEnabled(): boolean {
  if (process.env.ASSISTANT_ENABLED === "false") return false;
  if (process.env.ASSISTANT_ENABLED === "true") {
    return Boolean(process.env.OPENAI_API_KEY?.trim());
  }
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export function assistantModelName(): string {
  return process.env.ASSISTANT_MODEL?.trim() || "gpt-4o-mini";
}