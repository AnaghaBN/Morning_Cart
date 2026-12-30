import { randomUUID } from "crypto";
import { customAlphabet } from "nanoid";
import type { JsonOrder, JsonOrderLine } from "./types";
import { loadJsonState, updateJsonState } from "./state";

const publicIdAlphabet = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);

export async function jsonListOrders(customerId: string) {
  const state = await loadJsonState();
  const orders = state.orders
    .filter((o) => o.customer_id === customerId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return {
    orders: orders.map((o) => ({
      public_id: o.public_id,
      status: o.status,
      subtotal_cents: o.subtotal_cents,
      created_at: o.created_at,
      line_count: o.lines.length,
    })),
  };
}

export async function jsonGetOrder(publicId: string, customerId: string) {
  const state = await loadJsonState();
  const order = state.orders.find(
    (o) => o.public_id === publicId && o.customer_id === customerId,
  );
  if (!order) return null;

  return {
    public_id: order.public_id,
    status: order.status,
    email: order.email,
    customer_id: order.customer_id,
    subtotal_cents: order.subtotal_cents,
    lines: order.lines.map((l) => ({
      slug: l.slug,
      title: l.title,
      qty: l.qty,
      unit_price_cents: l.unit_price_cents,
      line_total_cents: l.line_total_cents,
    })),
    created_at: order.created_at,
  };
}

export async function jsonInsertOrder(order: JsonOrder): Promise<void> {
  await updateJsonState((state) => {
    state.orders.push(order);
  });
}

export function buildJsonOrder(params: {
  public_id: string;
  customer_id: string;
  email: string;
  subtotal_cents: number;
  lines: JsonOrderLine[];
}): JsonOrder {
  return {
    id: randomUUID(),
    public_id: params.public_id,
    customer_id: params.customer_id,
    email: params.email,
    status: "placed",
    subtotal_cents: params.subtotal_cents,
    created_at: new Date().toISOString(),
    lines: params.lines,
  };
}

export function newOrderPublicId(): string {
  return `ORD-${publicIdAlphabet()}`;
}

export async function jsonApplyStockAndInsertOrder(
  order: JsonOrder,
  decrements: Array<{ product_id: string; qty: number }>,
): Promise<void> {
  await updateJsonState((state) => {
    for (const { product_id, qty } of decrements) {
      const product = state.products.find((p) => p.id === product_id);
      if (!product || product.stock < qty) {
        throw new Error("insufficient_stock");
      }
    }
    for (const { product_id, qty } of decrements) {
      const product = state.products.find((p) => p.id === product_id)!;
      product.stock -= qty;
    }
    state.orders.push(order);
  });
}

export async function jsonCancelOrder(publicId: string, customerId: string) {
  const state = await loadJsonState();
  const order = state.orders.find(
    (o) => o.public_id === publicId && o.customer_id === customerId,
  );
  if (!order) throw new Error("not_found");
  if (order.status !== "placed") throw new Error("invalid_status");

  await updateJsonState((s) => {
    const o = s.orders.find(
      (x) => x.public_id === publicId && x.customer_id === customerId,
    )!;
    o.status = "cancelled";
    for (const line of o.lines) {
      const product = s.products.find((p) => p.id === line.product_id);
      if (product) product.stock += line.qty;
    }
  });

  return { public_id: publicId, status: "cancelled" as const };
}