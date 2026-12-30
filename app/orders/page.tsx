"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch, formatMoney } from "@/lib/client/api";

type OrderRow = {
  public_id: string;
  status: string;
  subtotal_cents: number;
  created_at: string;
  line_count: number;
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ orders: OrderRow[] }>("/api/orders")
      .then((data) => setOrders(data.orders))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold mb-6">Order history</h1>
      {loading ? (
        <p className="text-stone-600">Loading…</p>
      ) : orders.length === 0 ? (
        <p className="text-stone-600">No orders yet for this browser.</p>
      ) : (
        <ul className="space-y-3">
          {orders.map((o) => (
            <li key={o.public_id}>
              <Link
                href={`/orders/${o.public_id}`}
                className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3 hover:border-amber-700"
              >
                <div>
                  <p className="font-medium">{o.public_id}</p>
                  <p className="text-sm text-stone-500">
                    {new Date(o.created_at).toLocaleString()} · {o.line_count} items ·{" "}
                    {o.status}
                  </p>
                </div>
                <span className="font-semibold">{formatMoney(o.subtotal_cents)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}