"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiFetch, formatMoney } from "@/lib/client/api";
import type { CartView } from "@/lib/domain/cart-service";

export default function CartPage() {
  const [cart, setCart] = useState<CartView | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setCart(await apiFetch<CartView>("/api/cart"));
      setError(null);
    } catch {
      setError("Could not load cart");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function updateQty(productId: string, qty: number) {
    if (!cart) return;
    const nextQty = Math.max(0, qty);
    const items = cart.items
      .filter((i) => i.product_id !== productId || nextQty > 0)
      .map((i) =>
        i.product_id === productId ? { product_id: i.product_id, qty: nextQty } : {
          product_id: i.product_id,
          qty: i.qty,
        },
      );
    if (nextQty > 0 && !items.some((i) => i.product_id === productId)) {
      items.push({ product_id: productId, qty: nextQty });
    }
    setCart(
      await apiFetch<CartView>("/api/cart", {
        method: "PUT",
        body: JSON.stringify({ items }),
      }),
    );
  }

  if (error) {
    return <p className="mx-auto max-w-3xl px-4 py-8 text-stone-600">{error}</p>;
  }
  if (!cart) {
    return <p className="mx-auto max-w-3xl px-4 py-8 text-stone-600">Loading…</p>;
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold mb-6">Cart</h1>
      {cart.items.length === 0 ? (
        <p className="text-stone-600">
          Your cart is empty.{" "}
          <Link href="/search" className="text-amber-800 underline">
            Search the catalog
          </Link>
        </p>
      ) : (
        <>
          <ul className="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
            {cart.items.map((line) => (
              <li
                key={line.product_id}
                className="flex flex-wrap items-center justify-between gap-4 px-4 py-4"
              >
                <div>
                  <Link
                    href={`/products/${line.slug}`}
                    className="font-medium text-stone-900 hover:underline"
                  >
                    {line.title}
                  </Link>
                  <p className="text-sm text-stone-500">
                    {formatMoney(line.unit_price_cents)} each
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="h-8 w-8 rounded border border-stone-300"
                    onClick={() => updateQty(line.product_id, line.qty - 1)}
                  >
                    −
                  </button>
                  <span className="w-8 text-center text-sm">{line.qty}</span>
                  <button
                    type="button"
                    className="h-8 w-8 rounded border border-stone-300"
                    onClick={() => updateQty(line.product_id, line.qty + 1)}
                  >
                    +
                  </button>
                  <span className="ml-4 font-medium">{formatMoney(line.line_total_cents)}</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex items-center justify-between">
            <p className="text-lg font-semibold">
              Subtotal {formatMoney(cart.subtotal_cents)}
            </p>
            <Link
              href="/checkout"
              className="rounded-lg bg-amber-800 px-5 py-2.5 text-white font-medium hover:bg-amber-900"
            >
              Checkout
            </Link>
          </div>
        </>
      )}
    </div>
  );
}