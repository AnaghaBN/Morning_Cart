import type { ProductRow } from "@/lib/repositories/product-repository";
import { loadJsonState } from "./state";

export async function jsonListProducts(limit = 48): Promise<ProductRow[]> {
  const state = await loadJsonState();
  return state.products.slice(0, limit);
}

export async function jsonGetProductBySlug(slug: string): Promise<ProductRow | null> {
  const state = await loadJsonState();
  return state.products.find((p) => p.slug === slug) ?? null;
}

export async function jsonGetProductsByIds(ids: string[]): Promise<ProductRow[]> {
  if (ids.length === 0) return [];
  const state = await loadJsonState();
  const set = new Set(ids);
  return state.products.filter((p) => set.has(p.id));
}

export async function jsonGetAllProducts(): Promise<ProductRow[]> {
  const state = await loadJsonState();
  return state.products;
}