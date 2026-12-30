import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { isAssistantEnabled } from "@/lib/assistant/config";

export default function AssistantPage() {
  const enabled = isAssistantEnabled();

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-amber-950">Shopping assistant</h1>
      <p className="mt-2 text-sm text-stone-600">
        LangGraph-powered chat with tools for search, cart, and human-confirmed checkout.
      </p>
      <div className="mt-6">
        <AssistantPanel enabled={enabled} />
      </div>
    </div>
  );
}