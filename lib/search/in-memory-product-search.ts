import { jsonGetAllProducts } from "@/lib/storage/json/products";
import { cosineSimilarity } from "./vector-math";
import type { VectorHit } from "./vector-index";
import type { KeywordHit } from "./keyword-index";

export async function inMemoryQueryByEmbedding(
  embedding: number[],
  limit: number,
  excludeIds: string[] = [],
): Promise<VectorHit[]> {
  const products = await jsonGetAllProducts();
  const exclude = new Set(excludeIds);

  const scored = products
    .filter((p) => p.embedding && !exclude.has(p.id))
    .map((p) => {
      const sim = cosineSimilarity(embedding, p.embedding!);
      return {
        id: p.id,
        slug: p.slug,
        title: p.title,
        price_cents: p.price_cents,
        image_url: p.image_url,
        stock: p.stock,
        category: p.category,
        distance: 1 - sim,
      };
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);

  return scored;
}

export async function inMemorySearchByKeyword(
  q: string,
  limit: number,
  excludeIds: string[] = [],
): Promise<KeywordHit[]> {
  const products = await jsonGetAllProducts();
  const exclude = new Set(excludeIds);
  const needle = q.toLowerCase();
  const tokens = needle.split(/\W+/).filter(Boolean);

  const scored = products
    .filter((p) => !exclude.has(p.id))
    .map((p) => {
      const haystack = [p.title, p.description, p.category, ...p.tags]
        .join(" ")
        .toLowerCase();
      let score = 0;
      if (haystack.includes(needle)) score += 10;
      for (const t of tokens) {
        if (haystack.includes(t)) score += 1;
      }
      return { product: p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map(({ product }) => ({
    id: product.id,
    slug: product.slug,
    title: product.title,
    price_cents: product.price_cents,
    image_url: product.image_url,
    stock: product.stock,
  }));
}