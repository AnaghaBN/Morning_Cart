"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/client/api";
import type { CartView } from "@/lib/domain/cart-service";

type Props = {
  productId: string;
  disabled?: boolean;
  className?: string;
};

export function AddToCartButton({ productId, disabled, className }: Props) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleClick() {
    setLoading(true);
    setMessage(null);
    try {
      const cart = await apiFetch<CartView>("/api/cart");
      const items = cart.items.map((i) => ({
        product_id: i.product_id,
        qty: i.qty,
      }));
      const existing = items.find((i) => i.product_id === productId);
      if (existing) {
        existing.qty += 1;
      } else {
        items.push({ product_id: productId, qty: 1 });
      }
      await apiFetch("/api/cart", {
        method: "PUT",
        body: JSON.stringify({ items }),
      });
      setMessage("Added to cart");
    } catch {
      setMessage("Could not add — check stock");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        disabled={disabled || loading}
        onClick={handleClick}
        className="rounded-lg bg-amber-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 hover:bg-amber-900"
      >
        {loading ? "Adding…" : "Add to cart"}
      </button>
      {message && <p className="mt-2 text-sm text-stone-600">{message}</p>}
    </div>
  );
}