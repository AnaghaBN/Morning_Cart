import {
  CartValidationError,
  getCart,
  getRawCartItems,
  replaceCart,
} from "@/lib/domain/cart-service";
import { getProductBySlug } from "@/lib/repositories/product-repository";

export async function addToCartBySlug(
  customerId: string,
  slug: string,
  qty: number,
) {
  if (qty < 1) throw new Error("Quantity must be at least 1");
  const product = await getProductBySlug(slug);
  if (!product) throw new Error(`Unknown product slug: ${slug}`);

  const raw = await getRawCartItems(customerId);
  const existing = raw.find((i) => i.product_id === product.id);
  const nextQty = (existing?.qty ?? 0) + qty;
  const without = raw.filter((i) => i.product_id !== product.id);
  const items = [...without, { product_id: product.id, qty: nextQty }];

  try {
    return await replaceCart(customerId, items);
  } catch (e) {
    if (e instanceof CartValidationError) throw e;
    throw e;
  }
}

export async function setCartLineBySlug(
  customerId: string,
  slug: string,
  qty: number,
) {
  const product = await getProductBySlug(slug);
  if (!product) throw new Error(`Unknown product slug: ${slug}`);

  const raw = await getRawCartItems(customerId);
  const without = raw.filter((i) => i.product_id !== product.id);
  const items =
    qty <= 0 ? without : [...without, { product_id: product.id, qty }];

  return replaceCart(customerId, items);
}

export { getCart };