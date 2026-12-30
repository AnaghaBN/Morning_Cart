import type { ProductSummary } from "@/lib/types/schemas";

/** Minimum cosine-like score (0–1) to trust semantic-only matches when keyword finds nothing. */
export function minSemanticScore(): number {
  const raw = process.env.SEARCH_MIN_SCORE;
  if (raw) {
    const n = Number.parseFloat(raw);
    if (!Number.isNaN(n)) return n;
  }
  return 0.62;
}

/**
 * Drop weak semantic-only matches (e.g. query "brush" in a coffee catalog).
 * Keeps hits with a strong keyword match (title/category/tags), or scores above the threshold.
 */
export function filterSearchResults(
  results: ProductSummary[],
  strongKeywordMatchIds: Set<string>,
): ProductSummary[] {
  const minScore = minSemanticScore();

  const filtered = results.filter((r) => {
    if (strongKeywordMatchIds.has(r.id)) return true;
    if (r.score == null) return false;
    return r.score >= minScore;
  });

  return filtered.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}

export function isClearlyIrrelevant(
  results: ProductSummary[],
  strongKeywordMatchIds: Set<string>,
): boolean {
  if (results.length === 0) return true;
  if (strongKeywordMatchIds.size > 0) return false;
  const top = Math.max(...results.map((r) => r.score ?? 0));
  return top < minSemanticScore();
}