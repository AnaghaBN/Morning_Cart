import type { ProductSummary, SearchResponse } from "@/lib/types/schemas";
import { EmbedderUnavailable, embedText } from "./embedder";
import { searchByKeyword, strongKeywordMatchIds } from "./keyword-index";
import { filterSearchResults, isClearlyIrrelevant } from "./relevance";
import { queryByEmbedding } from "./vector-index";

function mapKeywordHits(
  hits: Awaited<ReturnType<typeof searchByKeyword>>,
): ProductSummary[] {
  return hits.map((h) => ({
    id: h.id,
    slug: h.slug,
    title: h.title,
    price_cents: h.price_cents,
    image_url: h.image_url,
    stock: h.stock,
    score: null,
  }));
}

export async function searchProducts(rawQuery: string): Promise<SearchResponse> {
  const queryText = rawQuery.trim();
  if (!queryText) {
    return { mode: "keyword", query: queryText, results: [] };
  }

  const [keywordHits, strongKeywordIds] = await Promise.all([
    searchByKeyword(queryText, 12),
    strongKeywordMatchIds(queryText),
  ]);

  try {
    const vector = await embedText(queryText);
    const hits = await queryByEmbedding(vector, 12);
    const semanticResults: ProductSummary[] = hits.map((h) => ({
      id: h.id,
      slug: h.slug,
      title: h.title,
      price_cents: h.price_cents,
      image_url: h.image_url,
      stock: h.stock,
      score: 1 - h.distance,
    }));

    if (isClearlyIrrelevant(semanticResults, strongKeywordIds)) {
      return { mode: "semantic", query: queryText, results: [] };
    }

    return {
      mode: "semantic",
      query: queryText,
      results: filterSearchResults(semanticResults, strongKeywordIds),
    };
  } catch (e) {
    if (!(e instanceof EmbedderUnavailable)) throw e;
    return {
      mode: "keyword",
      query: queryText,
      results: mapKeywordHits(keywordHits),
    };
  }
}