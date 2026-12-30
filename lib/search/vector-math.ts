const DIMENSIONS =
  Number.parseInt(process.env.EMBEDDING_DIMENSIONS ?? "1536", 10) || 1536;

export function embeddingDimensions(): number {
  return DIMENSIONS;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/** Parse pgvector text format "[0.1,0.2,...]" into number array. */
export function parseVector(raw: unknown): number[] | null {
  if (raw == null) return null;
  if (Array.isArray(raw)) return raw as number[];
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("[")) return null;
  try {
    const parsed = JSON.parse(trimmed) as number[];
    return parsed;
  } catch {
    const inner = trimmed.slice(1, -1);
    if (!inner) return [];
    return inner.split(",").map((s) => Number.parseFloat(s.trim()));
  }
}

export function vectorToSql(values: number[]): string {
  return `[${values.join(",")}]`;
}