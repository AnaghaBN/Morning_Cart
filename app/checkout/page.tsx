"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch, formatMoney } from "@/lib/client/api";
import type { CartView } from "@/lib/domain/cart-service";
import type { OrderView } from "@/lib/domain/order-service";

export default function CheckoutPage() {
  const router = useRouter();
  const [cart, setCart] = useState<CartView | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<CartView>("/api/cart")
      .then(setCart)
      .catch(() => setError("Could not load cart"));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const order = await apiFetch<OrderView>("/api/orders", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      router.push(`/orders/${order.public_id}?placed=1`);
    } catch (err: unknown) {
      const payload = (err as { payload?: { error?: string } }).payload;
      if (payload?.error === "insufficient_stock") {
        setError("Some items are no longer in stock. Update your cart.");
      } else if (payload?.error === "empty_cart") {
        setError("Your cart is empty.");
      } else {
        setError("Could not place order.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!cart && !error) {
    return <p className="mx-auto max-w-lg px-4 py-8">Loading…</p>;
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-8">
      <h1 className="text-2xl font-semibold mb-6">Checkout</h1>
      {cart && cart.items.length === 0 ? (
        <p>
          Cart is empty. <Link href="/search">Continue shopping</Link>
        </p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-6">
          <div className="rounded-xl border border-stone-200 bg-white p-4 text-sm">
            {cart?.items.map((line) => (
              <p key={line.product_id} className="flex justify-between py-1">
                <span>
                  {line.title} × {line.qty}
                </span>
                <span>{formatMoney(line.line_total_cents)}</span>
              </p>
            ))}
            <p className="mt-3 flex justify-between font-semibold border-t pt-3">
              <span>Total</span>
              <span>{formatMoney(cart?.subtotal_cents ?? 0)}</span>
            </p>
          </div>
          <label className="block">
            <span className="text-sm font-medium text-stone-700">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
              placeholder="you@example.com"
            />
          </label>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-amber-800 py-2.5 font-medium text-white disabled:opacity-50"
          >
            {submitting ? "Placing order…" : "Place order"}
          </button>
        </form>
      )}
    </div>
  );
}