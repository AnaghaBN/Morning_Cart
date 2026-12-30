import { customAlphabet } from "nanoid";
import { getPool } from "@/lib/db/pool";
import { getProductsByIds } from "@/lib/repositories/product-repository";
import { useJsonStorage } from "@/lib/storage/mode";
import {
  buildJsonOrder,
  jsonCancelOrder,
  jsonGetOrder,
  jsonListOrders,
  newOrderPublicId,
} from "@/lib/storage/json/orders";
import type { JsonOrderLine } from "@/lib/storage/json/types";
import { updateJsonState } from "@/lib/storage/json/state";
import { InsufficientStockError } from "./errors";
import { clearCart, getRawCartItems } from "./cart-service";

export { InsufficientStockError };

const publicId = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);

export type OrderLineSnapshot = {
  slug: string;
  title: string;
  qty: number;
  unit_price_cents: number;
  line_total_cents: number;
};

export type OrderView = {
  public_id: string;
  status: "placed" | "cancelled";
  email: string;
  customer_id: string;
  subtotal_cents: number;
  lines: OrderLineSnapshot[];
  created_at: string;
};

export async function placeOrder(customerId: string, email: string): Promise<OrderView> {
  if (useJsonStorage()) {
    return placeOrderJson(customerId, email);
  }

  const cartItems = await getRawCartItems(customerId);
  if (cartItems.length === 0) {
    throw new Error("empty_cart");
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const products = await getProductsByIds(cartItems.map((c) => c.product_id));
    const byId = new Map(products.map((p) => [p.id, p]));

    const stockIssues: InsufficientStockError["details"] = [];
    for (const line of cartItems) {
      const locked = await client.query<{ stock: number; slug: string }>(
        `SELECT stock, slug FROM products WHERE id = $1 FOR UPDATE`,
        [line.product_id],
      );
      const row = locked.rows[0];
      const meta = byId.get(line.product_id);
      if (!row || !meta) continue;
      if (row.stock < line.qty) {
        stockIssues.push({
          slug: row.slug,
          requested: line.qty,
          available: row.stock,
        });
      }
    }

    if (stockIssues.length > 0) {
      await client.query("ROLLBACK");
      throw new InsufficientStockError(stockIssues);
    }

    const orderPublicId = `ORD-${publicId()}`;
    let subtotal = 0;
    const snapshots: Array<{
      product_id: string;
      qty: number;
      unit_price_cents: number;
      line_total_cents: number;
      slug: string;
      title: string;
    }> = [];

    for (const line of cartItems) {
      const product = byId.get(line.product_id)!;
      const lineTotal = product.price_cents * line.qty;
      subtotal += lineTotal;
      snapshots.push({
        product_id: product.id,
        qty: line.qty,
        unit_price_cents: product.price_cents,
        line_total_cents: lineTotal,
        slug: product.slug,
        title: product.title,
      });

      await client.query(`UPDATE products SET stock = stock - $2 WHERE id = $1`, [
        line.product_id,
        line.qty,
      ]);
    }

    const orderResult = await client.query<{
      id: string;
      created_at: Date;
    }>(
      `INSERT INTO orders (public_id, customer_id, email, status, subtotal_cents)
       VALUES ($1, $2, $3, 'placed', $4)
       RETURNING id, created_at`,
      [orderPublicId, customerId, email, subtotal],
    );

    const orderId = orderResult.rows[0]!.id;

    for (const s of snapshots) {
      await client.query(
        `INSERT INTO order_lines (order_id, product_id, qty, unit_price_cents, line_total_cents)
         VALUES ($1, $2, $3, $4, $5)`,
        [orderId, s.product_id, s.qty, s.unit_price_cents, s.line_total_cents],
      );
    }

    await client.query("COMMIT");
    await clearCart(customerId);

    return {
      public_id: orderPublicId,
      status: "placed",
      email,
      customer_id: customerId,
      subtotal_cents: subtotal,
      lines: snapshots.map((s) => ({
        slug: s.slug,
        title: s.title,
        qty: s.qty,
        unit_price_cents: s.unit_price_cents,
        line_total_cents: s.line_total_cents,
      })),
      created_at: orderResult.rows[0]!.created_at.toISOString(),
    };
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

async function placeOrderJson(customerId: string, email: string): Promise<OrderView> {
  const cartItems = await getRawCartItems(customerId);
  if (cartItems.length === 0) {
    throw new Error("empty_cart");
  }

  const products = await getProductsByIds(cartItems.map((c) => c.product_id));
  const byId = new Map(products.map((p) => [p.id, p]));

  const stockIssues: InsufficientStockError["details"] = [];
  for (const line of cartItems) {
    const product = byId.get(line.product_id);
    if (!product) continue;
    if (product.stock < line.qty) {
      stockIssues.push({
        slug: product.slug,
        requested: line.qty,
        available: product.stock,
      });
    }
  }
  if (stockIssues.length > 0) {
    throw new InsufficientStockError(stockIssues);
  }

  const orderPublicId = newOrderPublicId();
  let subtotal = 0;
  const lines: JsonOrderLine[] = [];
  const decrements: Array<{ product_id: string; qty: number }> = [];

  for (const line of cartItems) {
    const product = byId.get(line.product_id)!;
    const lineTotal = product.price_cents * line.qty;
    subtotal += lineTotal;
    lines.push({
      product_id: product.id,
      slug: product.slug,
      title: product.title,
      qty: line.qty,
      unit_price_cents: product.price_cents,
      line_total_cents: lineTotal,
    });
    decrements.push({ product_id: product.id, qty: line.qty });
  }

  const order = buildJsonOrder({
    public_id: orderPublicId,
    customer_id: customerId,
    email,
    subtotal_cents: subtotal,
    lines,
  });

  await updateJsonState((state) => {
    for (const { product_id, qty } of decrements) {
      const product = state.products.find((p) => p.id === product_id)!;
      product.stock -= qty;
    }
    state.orders.push(order);
    delete state.carts[customerId];
  });

  return {
    public_id: orderPublicId,
    status: "placed",
    email,
    customer_id: customerId,
    subtotal_cents: subtotal,
    lines: lines.map((l) => ({
      slug: l.slug,
      title: l.title,
      qty: l.qty,
      unit_price_cents: l.unit_price_cents,
      line_total_cents: l.line_total_cents,
    })),
    created_at: order.created_at,
  };
}

export async function cancelOrder(
  publicIdValue: string,
  customerId: string,
): Promise<{ public_id: string; status: "cancelled" }> {
  if (useJsonStorage()) {
    return jsonCancelOrder(publicIdValue, customerId);
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const orderResult = await client.query<{ id: string; status: string }>(
      `SELECT id, status FROM orders WHERE public_id = $1 AND customer_id = $2 FOR UPDATE`,
      [publicIdValue, customerId],
    );
    const order = orderResult.rows[0];
    if (!order) {
      await client.query("ROLLBACK");
      throw new Error("not_found");
    }
    if (order.status !== "placed") {
      await client.query("ROLLBACK");
      throw new Error("invalid_status");
    }

    const lines = await client.query<{ product_id: string; qty: number }>(
      `SELECT product_id, qty FROM order_lines WHERE order_id = $1`,
      [order.id],
    );

    for (const line of lines.rows) {
      await client.query(`UPDATE products SET stock = stock + $2 WHERE id = $1`, [
        line.product_id,
        line.qty,
      ]);
    }

    await client.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [order.id]);
    await client.query("COMMIT");

    return { public_id: publicIdValue, status: "cancelled" };
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}

export async function listOrders(customerId: string) {
  if (useJsonStorage()) {
    return jsonListOrders(customerId);
  }
  const { query } = await import("@/lib/db/pool");
  const result = await query<{
    public_id: string;
    status: string;
    subtotal_cents: number;
    created_at: Date;
    line_count: string;
  }>(
    `SELECT o.public_id, o.status, o.subtotal_cents, o.created_at,
            COUNT(ol.id)::text AS line_count
     FROM orders o
     LEFT JOIN order_lines ol ON ol.order_id = o.id
     WHERE o.customer_id = $1
     GROUP BY o.id
     ORDER BY o.created_at DESC`,
    [customerId],
  );

  return {
    orders: result.rows.map((row) => ({
      public_id: row.public_id,
      status: row.status,
      subtotal_cents: row.subtotal_cents,
      created_at: row.created_at.toISOString(),
      line_count: Number(row.line_count),
    })),
  };
}

export async function getOrder(publicIdValue: string, customerId: string) {
  if (useJsonStorage()) {
    return jsonGetOrder(publicIdValue, customerId);
  }
  const { query } = await import("@/lib/db/pool");
  const orderResult = await query<{
    public_id: string;
    status: string;
    email: string;
    customer_id: string;
    subtotal_cents: number;
    created_at: Date;
  }>(
    `SELECT public_id, status, email, customer_id, subtotal_cents, created_at
     FROM orders WHERE public_id = $1 AND customer_id = $2`,
    [publicIdValue, customerId],
  );

  const order = orderResult.rows[0];
  if (!order) return null;

  const lines = await query<{
    slug: string;
    title: string;
    qty: number;
    unit_price_cents: number;
    line_total_cents: number;
  }>(
    `SELECT p.slug, p.title, ol.qty, ol.unit_price_cents, ol.line_total_cents
     FROM order_lines ol
     JOIN products p ON p.id = ol.product_id
     WHERE ol.order_id = (SELECT id FROM orders WHERE public_id = $1)`,
    [publicIdValue],
  );

  return {
    public_id: order.public_id,
    status: order.status as "placed" | "cancelled",
    email: order.email,
    customer_id: order.customer_id,
    subtotal_cents: order.subtotal_cents,
    lines: lines.rows,
    created_at: order.created_at.toISOString(),
  };
}