import type { ProductRow } from "@/lib/repositories/product-repository";

export type JsonCartItem = { product_id: string; qty: number };

export type JsonOrderLine = {
  product_id: string;
  slug: string;
  title: string;
  qty: number;
  unit_price_cents: number;
  line_total_cents: number;
};

export type JsonOrder = {
  id: string;
  public_id: string;
  customer_id: string;
  email: string;
  status: "placed" | "cancelled";
  subtotal_cents: number;
  created_at: string;
  lines: JsonOrderLine[];
};

export type JsonState = {
  products: ProductRow[];
  carts: Record<string, JsonCartItem[]>;
  orders: JsonOrder[];
};