import {
  AIMessage,
  BaseMessage,
  SystemMessage,
  ToolMessage,
} from "@langchain/core/messages";
import { ChatOpenAI } from "@langchain/openai";
import {
  Annotation,
  Command,
  END,
  MemorySaver,
  MessagesAnnotation,
  START,
  StateGraph,
  interrupt,
} from "@langchain/langgraph";
import { z } from "zod";
import { assistantModelName } from "./config";
import {
  createAssistantTools,
  executePlaceOrder,
  REQUEST_PLACE_ORDER_TOOL,
} from "./tools";

const SYSTEM_PROMPT = `You are the Morning Cart shopping assistant for a coffee storefront.
Help shoppers search the catalog, manage their cart, and place orders.

Rules:
- Use search_products for discovery; cite product slugs when suggesting items.
- Use add_to_cart / update_cart_line / get_cart for cart changes.
- To checkout, call request_place_order with the shopper's email. You cannot place an order yourself — the UI requires explicit confirmation.
- Be concise and friendly. Prices are in cents in tool JSON; show dollars to users (divide by 100).
- If stock is insufficient, explain and suggest a lower quantity.`;

const AssistantAnnotation = Annotation.Root({
  ...MessagesAnnotation.spec,
  customerId: Annotation<string>({
    reducer: (prev, next) => next ?? prev,
    default: () => "",
  }),
});

type AssistantState = typeof AssistantAnnotation.State;

const resumeSchema = z.object({
  approved: z.boolean(),
  email: z.string().email().optional(),
});

let compiledGraph: ReturnType<typeof buildGraph> | null = null;

function buildGraph() {
  const checkpointer = new MemorySaver();

  async function agent(state: AssistantState) {
    const tools = createAssistantTools(state.customerId);
    const model = new ChatOpenAI({
      model: assistantModelName(),
      temperature: 0.2,
    }).bindTools(tools);

    const response = await model.invoke([
      new SystemMessage(SYSTEM_PROMPT),
      ...state.messages,
    ]);

    return { messages: [response] };
  }

  async function runTools(state: AssistantState) {
    const tools = createAssistantTools(state.customerId);
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
    const last = state.messages.at(-1);
    if (!last || !AIMessage.isInstance(last) || !last.tool_calls?.length) {
      return { messages: [] };
    }

    const toolMessages: ToolMessage[] = [];
    for (const call of last.tool_calls) {
      const runnable = byName[call.name];
      let content: string;
      try {
        if (!runnable) {
          content = JSON.stringify({ error: `Unknown tool: ${call.name}` });
        } else {
          const args =
            typeof call.args === "string"
              ? JSON.parse(call.args)
              : call.args;
          const result = await (
            runnable as { invoke: (input: Record<string, unknown>) => Promise<unknown> }
          ).invoke(args as Record<string, unknown>);
          content =
            typeof result === "string" ? result : JSON.stringify(result);
        }
      } catch (e) {
        content = JSON.stringify({
          error: e instanceof Error ? e.message : "tool_failed",
        });
      }
      toolMessages.push(
        new ToolMessage({
          content,
          tool_call_id: call.id ?? call.name,
        }),
      );
    }
    return { messages: toolMessages };
  }

  function lastToolNames(messages: BaseMessage[]): string[] {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m && AIMessage.isInstance(m) && m.tool_calls?.length) {
        return m.tool_calls.map((t) => t.name);
      }
    }
    return [];
  }

  function extractPlaceOrderEmail(messages: BaseMessage[]): string | null {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m && AIMessage.isInstance(m) && m.tool_calls?.length) {
        const call = m.tool_calls.find((t) => t.name === REQUEST_PLACE_ORDER_TOOL);
        if (call) {
          const args =
            typeof call.args === "string" ? JSON.parse(call.args) : call.args;
          return typeof args.email === "string" ? args.email : null;
        }
      }
    }
    return null;
  }

  async function confirmOrder(state: AssistantState) {
    const email = extractPlaceOrderEmail(state.messages);
    const cartTool = createAssistantTools(state.customerId).find(
      (t) => t.name === "get_cart",
    );
    const cartJson = cartTool
      ? await (
          cartTool as { invoke: (input: Record<string, unknown>) => Promise<unknown> }
        ).invoke({})
      : "{}";
    const cart = JSON.parse(
      typeof cartJson === "string" ? cartJson : JSON.stringify(cartJson),
    );

    const decision = interrupt(
      {
        kind: "place_order",
        email,
        cart,
      },
      {
        responseSchema: resumeSchema,
      },
    ) as z.infer<typeof resumeSchema>;

    if (!decision.approved) {
      return {
        messages: [
          new AIMessage(
            "No problem — I cancelled the order. Your cart is unchanged.",
          ),
        ],
      };
    }

    const placeEmail = decision.email ?? email;
    if (!placeEmail) {
      return {
        messages: [
          new AIMessage(
            "I need an email address before I can place the order.",
          ),
        ],
      };
    }

    try {
      const order = await executePlaceOrder(state.customerId, placeEmail);
      return {
        messages: [
          new AIMessage(
            `Order ${order.public_id} is placed (${(order.subtotal_cents / 100).toFixed(2)} USD). You can view it under Orders.`,
          ),
        ],
      };
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : "Order could not be placed.";
      return {
        messages: [
          new AIMessage(`Sorry, the order failed: ${msg}`),
        ],
      };
    }
  }

  function routeAfterAgent(state: AssistantState): "tools" | typeof END {
    const last = state.messages.at(-1);
    if (last && AIMessage.isInstance(last) && last.tool_calls?.length) {
      return "tools";
    }
    return END;
  }

  function routeAfterTools(state: AssistantState): "agent" | "confirm" {
    const names = lastToolNames(state.messages);
    if (names.includes(REQUEST_PLACE_ORDER_TOOL)) return "confirm";
    return "agent";
  }

  const workflow = new StateGraph(AssistantAnnotation)
    .addNode("agent", agent)
    .addNode("tools", runTools)
    .addNode("confirm", confirmOrder)
    .addEdge(START, "agent")
    .addConditionalEdges("agent", routeAfterAgent, ["tools", END])
    .addConditionalEdges("tools", routeAfterTools, ["agent", "confirm"])
    .addEdge("confirm", END);

  return workflow.compile({ checkpointer });
}

export function getAssistantGraph() {
  if (!compiledGraph) compiledGraph = buildGraph();
  return compiledGraph;
}

export type PlaceOrderInterrupt = {
  kind: "place_order";
  email: string | null;
  cart: unknown;
};

export function getInterruptPayload(
  tasks: { interrupts?: { value: unknown }[] }[] | undefined,
): PlaceOrderInterrupt | null {
  const interruptEntry = tasks?.[0]?.interrupts?.[0];
  if (!interruptEntry?.value) return null;
  const value = interruptEntry.value as PlaceOrderInterrupt;
  if (value.kind === "place_order") return value;
  return null;
}

export { Command, AssistantAnnotation };