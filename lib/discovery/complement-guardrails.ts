import complementCategories from "./complement-categories.json";
import { cosineSimilarity } from "@/lib/search/vector-math";

const ANTI_SIMILAR_THRESHOLD = 0.92;

export function allowedComplementCategories(pivotCategory: string): string[] {
  const map = complementCategories as Record<string, string[]>;
  return map[pivotCategory] ?? [];
}

export function isAllowedComplementCategory(
  pivotCategory: string,
  candidateCategory: string,
): boolean {
  const allowed = allowedComplementCategories(pivotCategory);
  if (allowed.length === 0) return pivotCategory !== candidateCategory;
  return allowed.includes(candidateCategory);
}

export function isTooSimilarToPivot(
  pivotEmbedding: number[] | null,
  candidateEmbedding: number[] | null,
): boolean {
  if (!pivotEmbedding || !candidateEmbedding) return false;
  return cosineSimilarity(pivotEmbedding, candidateEmbedding) >= ANTI_SIMILAR_THRESHOLD;
}