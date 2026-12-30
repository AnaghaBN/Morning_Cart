import { HumanMessage } from "@langchain/core/messages";
import {
  AssistantAnnotation,
  Command,
  getAssistantGraph,
  getInterruptPayload,
  type PlaceOrderInterrupt,
} from "./graph";
import { toChatDtos } from "./messages";

export type AssistantRunResult = {
  threadId: string;
  messages: ReturnType<typeof toChatDtos>;
  status: "complete" | "awaiting_confirmation";
  interrupt?: PlaceOrderInterrupt;
};

function threadConfig(threadId: string) {
  return { configurable: { thread_id: threadId } };
}

export async function runAssistantMessage(
  threadId: string,
  customerId: string,
  message: string,
): Promise<AssistantRunResult> {
  const graph = getAssistantGraph();
  const input = {
    messages: [new HumanMessage(message)],
    customerId,
  };

  await graph.invoke(input, threadConfig(threadId));
  return snapshotResult(threadId);
}

export async function resumeAssistantOrder(
  threadId: string,
  approved: boolean,
  email?: string,
): Promise<AssistantRunResult> {
  const graph = getAssistantGraph();
  await graph.invoke(
    new Command({
      resume: { approved, email },
    }),
    threadConfig(threadId),
  );
  return snapshotResult(threadId);
}

async function snapshotResult(threadId: string): Promise<AssistantRunResult> {
  const graph = getAssistantGraph();
  const state = await graph.getState(threadConfig(threadId));
  const values = state.values as typeof AssistantAnnotation.State;
  const interrupt = getInterruptPayload(
    state.tasks as { interrupts?: { value: unknown }[] }[] | undefined,
  );

  if (interrupt) {
    return {
      threadId,
      messages: toChatDtos(values.messages ?? []),
      status: "awaiting_confirmation",
      interrupt,
    };
  }

  return {
    threadId,
    messages: toChatDtos(values.messages ?? []),
    status: "complete",
  };
}