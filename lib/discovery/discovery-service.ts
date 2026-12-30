import { cacheGet, cacheSet } from "@/lib/cache/redis";
import { complementQueryTemplate, embedText, EmbedderUnavailable } from "@/lib/search/embedder";
import { searchByKeyword } from "@/lib/search/keyword-index";
import { getProductVectors, queryByEmbedding } from "@/lib/search/vector-index";
import {
  getProductBySlug,
  getProductsByIds,
  toSummary,
  type ProductRow,
} from "@/lib/repositories/product-repository";
import type { ProductSummary, RelatedPayload } from "@/lib/types/schemas";
import {
  isAllowedComplementCategory,
  isTooSimilarToPivot,
} from "./complement-guardrails";

const RELATED_CACHE_TTL = 60 * 15;

async function getSimilarForProduct(product: ProductRow): Promise<ProductSummary[]> {
  if (!product.embedding) return [];
  const hits = await queryByEmbedding(product.embedding, 8, [product.id]);
  return hits.map((h) => ({
    id: h.id,
    slug: h.slug,
    title: h.title,
    price_cents: h.price_cents,
    image_url: h.image_url,
    stock: h.stock,
    score: 1 - h.distance,
  }));
}

async function filterComplementCandidates(
  pivot: ProductRow,
  candidateIds: string[],
  excludeSimilarIds: Set<string>,
): Promise<ProductSummary[]> {
  const candidates = await getProductsByIds(candidateIds);
  const pivotEmbedding = pivot.embedding;

  const filtered: ProductSummary[] = [];
  for (const c of candidates) {
    if (c.id === pivot.id) continue;
    if (excludeSimilarIds.has(c.id)) continue;
    if (!isAllowedComplementCategory(pivot.category, c.category)) continue;
    if (isTooSimilarToPivot(pivotEmbedding, c.embedding)) continue;
    filtered.push(toSummary(c));
    if (filtered.length >= 6) break;
  }
  return filtered;
}

async function getComplementsForProduct(
  product: ProductRow,
  similarIds: Set<string>,
): Promise<ProductSummary[]> {
  let queryVector = product.complement_embedding;

  if (!queryVector) {
    try {
      const text =
        product.complement_query_text ??
        complementQueryTemplate(product);
      queryVector = await embedText(text);
    } catch {
      queryVector = null;
    }
  }

  if (queryVector) {
    const hits = await queryByEmbedding(queryVector, 20, [product.id]);
    const ids = hits.map((h) => h.id);
    const complements = await filterComplementCandidates(product, ids, similarIds);
    if (complements.length > 0) return complements;
  }

  try {
    const keywordQuery = `${product.title} accessories pair with`;
    const hits = await searchByKeyword(keywordQuery, 15, [product.id]);
    const complements = await filterComplementCandidates(
      product,
      hits.map((h) => h.id),
      similarIds,
    );
    if (complements.length > 0) return complements;
  } catch {
    // continue to fallback
  }

  if (product.complement_product_ids.length > 0) {
    return filterComplementCandidates(product, product.complement_product_ids, similarIds);
  }

  return [];
}

export async function getRelated(slug: string): Promise<RelatedPayload | null> {
  const cached = await cacheGet<RelatedPayload>(`related:v1:${slug}`);
  if (cached) return cached;

  const product = await getProductBySlug(slug);
  if (!product) return null;

  const similar = await getSimilarForProduct(product);
  const similarIds = new Set(similar.map((s) => s.id));
  const complements = await getComplementsForProduct(product, similarIds);

  const complementIds = new Set(complements.map((c) => c.id));
  const dedupedSimilar = similar.filter((s) => !complementIds.has(s.id));

  const payload: RelatedPayload = {
    similar: dedupedSimilar,
    complements,
  };

  await cacheSet(`related:v1:${slug}`, payload, RELATED_CACHE_TTL);
  return payload;
}

export async function getSimilar(slug: string): Promise<ProductSummary[]> {
  const related = await getRelated(slug);
  return related?.similar ?? [];
}

export async function getComplements(slug: string): Promise<ProductSummary[]> {
  const related = await getRelated(slug);
  return related?.complements ?? [];
}