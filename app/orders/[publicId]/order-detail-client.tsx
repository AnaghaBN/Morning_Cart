"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { apiFetch, formatMoney } from "@/lib/client/api";
import type { OrderView } from "@/lib/domain/order-service";

function OrderDetailInner({ publicId }: { publicId: string }) {
  const searchParams = useSearchParams();
  const placed = searchParams.get("placed") === "1";

  const [order, setOrder] = useState<OrderView | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    try {
      setOrder(await apiFetch<OrderView>(`/api/orders/${publicId}`));
    } catch {
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, [publicId]);

  useEffect(() => {
    load();
  }, [load]);

  async function cancel() {
    setCancelling(true);
    try {
      await apiFetch(`/api/orders/${publicId}/cancel`, { method: "POST" });
      await load();
    } finally {
      setCancelling(false);
    }
  }

  if (loading) return <p>Loading…</p>;
  if (!order) return <p>Order not found.</p>;

  return (
    <>
      {placed && (
        <p className="mb-4 rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-green-900 text-sm">
          Order placed. Save <strong>{order.public_id}</strong> for your records.
        </p>
      )}
      <h1 className="text-2xl font-semibold">{order.public_id}</h1>
      <p className="text-sm text-stone-500 mt-1 capitalize">Status: {order.status}</p>
      <ul className="mt-6 space-y-2 rounded-xl border bg-white p-4">
        {order.lines.map((line) => (
          <li key={`${line.slug}-${line.qty}`} className="flex justify-between text-sm">
            <span>
              {line.title} × {line.qty}
            </span>
            <span>{formatMoney(line.line_total_cents)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 font-semibold">Total {formatMoney(order.subtotal_cents)}</p>
      {order.status === "placed" && (
        <button
          type="button"
          onClick={cancel}
          disabled={cancelling}
          className="mt-6 rounded-lg border border-stone-300 px-4 py-2 text-sm hover:bg-stone-100"
        >
          {cancelling ? "Cancelling…" : "Cancel order"}
        </button>
      )}
      <p className="mt-8">
        <Link href="/orders" className="text-amber-800 underline text-sm">
          Back to history
        </Link>
      </p>
    </>
  );
}

export function OrderDetailClient({ publicId }: { publicId: string }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <OrderDetailInner publicId={publicId} />
    </Suspense>
  );
}