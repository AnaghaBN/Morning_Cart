import { query } from "@/lib/db/pool";
import { getProductsByIds } from "@/lib/repositories/product-repository";
import { useJsonStorage } from "@/lib/storage/mode";
import {
  jsonClearCart,
  jsonGetCartItems,
  jsonSetCartItems,
} from "@/lib/storage/json/cart";

export type CartLine = {
  product_id: string;
  slug: string;
  title: string;
  qty: number;
  unit_price_cents: number;
  line_total_cents: number;
};

export type CartView = {
  customer_id: string;
  items: CartLine[];
  subtotal_cents: number;
};

type RawCartItem = { product_id: string; qty: number };

export async function getCart(customerId: string): Promise<CartView> {
  if (useJsonStorage()) {
    const raw = await jsonGetCartItems(customerId);
    return hydrateCart(customerId, raw);
  }
  const result = await query<{ items: RawCartItem[] }>(
    `SELECT items FROM carts WHERE customer_id = $1`,
    [customerId],
  );
  const raw = result.rows[0]?.items ?? [];
  return hydrateCart(customerId, raw);
}

export async function replaceCart(customerId: string, items: RawCartItem[]): Promise<CartView> {
  const productIds = items.map((i) => i.product_id);
  const products = await getProductsByIds(productIds);
  const byId = new Map(products.map((p) => [p.id, p]));

  for (const item of items) {
    const product = byId.get(item.product_id);
    if (!product) {
      throw new CartValidationError(`Unknown product: ${item.product_id}`);
    }
    if (item.qty > product.stock) {
      throw new CartValidationError(`Insufficient stock for ${product.slug}`, {
        slug: product.slug,
        requested: item.qty,
        available: product.stock,
      });
    }
  }

  if (useJsonStorage()) {
    await jsonSetCartItems(customerId, items);
  } else {
    await query(
      `INSERT INTO carts (customer_id, items, updated_at)
       VALUES ($1, $2::jsonb, now())
       ON CONFLICT (customer_id) DO UPDATE SET items = $2::jsonb, updated_at = now()`,
      [customerId, JSON.stringify(items)],
    );
  }

  return hydrateCart(customerId, items);
}

export class CartValidationError extends Error {
  details?: { slug: string; requested: number; available: number };

  constructor(message: string, details?: CartValidationError["details"]) {
    super(message);
    this.name = "CartValidationError";
    this.details = details;
  }
}

async function hydrateCart(customerId: string, raw: RawCartItem[]): Promise<CartView> {
  const products = await getProductsByIds(raw.map((r) => r.product_id));
  const byId = new Map(products.map((p) => [p.id, p]));

  const items: CartLine[] = [];
  let subtotal = 0;
  for (const line of raw) {
    const product = byId.get(line.product_id);
    if (!product) continue;
    const lineTotal = product.price_cents * line.qty;
    subtotal += lineTotal;
    items.push({
      product_id: product.id,
      slug: product.slug,
      title: product.title,
      qty: line.qty,
      unit_price_cents: product.price_cents,
      line_total_cents: lineTotal,
    });
  }

  return { customer_id: customerId, items, subtotal_cents: subtotal };
}

export async function clearCart(customerId: string) {
  if (useJsonStorage()) {
    await jsonClearCart(customerId);
    return;
  }
  await query(`DELETE FROM carts WHERE customer_id = $1`, [customerId]);
}

export async function getRawCartItems(customerId: string): Promise<RawCartItem[]> {
  if (useJsonStorage()) return jsonGetCartItems(customerId);
  const result = await query<{ items: RawCartItem[] }>(
    `SELECT items FROM carts WHERE customer_id = $1`,
    [customerId],
  );
  return result.rows[0]?.items ?? [];
}