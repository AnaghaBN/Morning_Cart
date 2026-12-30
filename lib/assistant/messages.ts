import {
  AIMessage,
  BaseMessage,
  HumanMessage,
  ToolMessage,
} from "@langchain/core/messages";

export type ChatMessageDto = {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
};

function messageText(content: BaseMessage["content"]): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text: string }).text);
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return JSON.stringify(content);
}

export function toChatDtos(messages: BaseMessage[]): ChatMessageDto[] {
  const out: ChatMessageDto[] = [];
  for (const m of messages) {
    const type = m._getType();
    if (type === "human") {
      out.push({
        id: m.id ?? crypto.randomUUID(),
        role: "user",
        content: messageText(m.content),
      });
    } else if (type === "ai") {
      const ai = m as AIMessage;
      if (ai.tool_calls?.length && !messageText(ai.content)) continue;
      out.push({
        id: m.id ?? crypto.randomUUID(),
        role: "assistant",
        content: messageText(ai.content) || "(thinking…)",
      });
    } else if (type === "tool") {
      const tool = m as ToolMessage;
      out.push({
        id: m.id ?? crypto.randomUUID(),
        role: "tool",
        content: messageText(tool.content),
      });
    }
  }
  return out;
}

export function latestAssistantText(messages: BaseMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && m._getType() === "ai") {
      const text = messageText(m.content);
      if (text) return text;
    }
  }
  return null;
}

export function humanMessage(text: string) {
  return new HumanMessage(text);
}