"use client";

import { useCallback, useMemo, useState } from "react";
import { getOrCreateCustomerId } from "@/lib/client/customer-id";

type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
};

type CartPreview = {
  items?: Array<{
    slug: string;
    title: string;
    qty: number;
    line_total_cents: number;
  }>;
  subtotal_cents?: number;
};

type AssistantResponse = {
  threadId: string;
  messages: ChatMessage[];
  status: "complete" | "awaiting_confirmation";
  interrupt?: {
    kind: string;
    email: string | null;
    cart: CartPreview;
  };
};

function headers(): HeadersInit {
  return {
    "Content-Type": "application/json",
    "X-Customer-Id": getOrCreateCustomerId(),
  };
}

function formatUsd(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export function AssistantPanel({ enabled }: { enabled: boolean }) {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [awaiting, setAwaiting] = useState<AssistantResponse["interrupt"] | null>(
    null,
  );
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const visibleMessages = useMemo(
    () => messages.filter((m) => m.role !== "tool"),
    [messages],
  );

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || pending || !enabled) return;
    setError(null);
    setPending(true);
    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: text },
    ]);

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ threadId, message: text }),
      });
      const data = (await res.json()) as AssistantResponse & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Request failed");
        return;
      }
      setThreadId(data.threadId);
      setMessages(data.messages);
      if (data.status === "awaiting_confirmation" && data.interrupt) {
        setAwaiting(data.interrupt);
        setEmail(data.interrupt.email ?? "");
      } else {
        setAwaiting(null);
      }
    } catch {
      setError("Network error");
    } finally {
      setPending(false);
    }
  }, [enabled, input, pending, threadId]);

  const resume = useCallback(
    async (approved: boolean) => {
      if (!threadId || pending) return;
      setPending(true);
      setError(null);
      try {
        const res = await fetch("/api/assistant/resume", {
          method: "POST",
          headers: headers(),
          body: JSON.stringify({
            threadId,
            approved,
            email: approved ? email : undefined,
          }),
        });
        const data = (await res.json()) as AssistantResponse & { error?: string };
        if (!res.ok) {
          setError(data.error ?? "Resume failed");
          return;
        }
        setMessages(data.messages);
        setAwaiting(
          data.status === "awaiting_confirmation" ? data.interrupt ?? null : null,
        );
      } catch {
        setError("Network error");
      } finally {
        setPending(false);
      }
    },
    [email, pending, threadId],
  );

  if (!enabled) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
        <p className="font-medium">Shopping assistant is off</p>
        <p className="mt-2 text-amber-900/80">
          Set <code className="rounded bg-white/80 px-1">ASSISTANT_ENABLED=true</code> and{" "}
          <code className="rounded bg-white/80 px-1">OPENAI_API_KEY</code> in{" "}
          <code className="rounded bg-white/80 px-1">.env.local</code>, then restart the dev server.
        </p>
      </div>
    );
  }

  const cart = awaiting?.cart;

  return (
    <div className="flex h-[min(70vh,640px)] flex-col rounded-xl border border-stone-200 bg-white shadow-sm">
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {visibleMessages.length === 0 && (
          <p className="text-sm text-stone-500">
            Try: &ldquo;Find a light roast for pour over&rdquo; or &ldquo;Add Ethiopian Yirgacheffe to
            my cart&rdquo;.
          </p>
        )}
        {visibleMessages.map((m) => (
          <div
            key={m.id}
            className={
              m.role === "user"
                ? "ml-8 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950"
                : "mr-8 rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-800"
            }
          >
            {m.content}
          </div>
        ))}
        {awaiting && cart && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
            <p className="font-semibold text-amber-950">Confirm order</p>
            <ul className="mt-2 space-y-1 text-amber-900">
              {cart.items?.map((line) => (
                <li key={line.slug}>
                  {line.title} × {line.qty} — {formatUsd(line.line_total_cents)}
                </li>
              ))}
            </ul>
            {cart.subtotal_cents != null && (
              <p className="mt-2 font-medium">
                Total {formatUsd(cart.subtotal_cents)}
              </p>
            )}
            <label className="mt-3 block text-xs font-medium text-amber-900">
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded border border-amber-200 bg-white px-2 py-1.5 text-sm"
              />
            </label>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={pending || !email}
                onClick={() => resume(true)}
                className="rounded bg-amber-800 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                Place order
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => resume(false)}
                className="rounded border border-stone-300 px-3 py-1.5 text-sm text-stone-700"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
      <div className="flex gap-2 border-t border-stone-200 p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
          disabled={pending || Boolean(awaiting)}
          placeholder={awaiting ? "Confirm or cancel the order above…" : "Ask the assistant…"}
          className="flex-1 rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-amber-600"
        />
        <button
          type="button"
          onClick={send}
          disabled={pending || Boolean(awaiting) || !input.trim()}
          className="rounded-lg bg-amber-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  );
}