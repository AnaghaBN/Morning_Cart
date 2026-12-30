import { query } from "@/lib/db/pool";
import { useJsonStorage } from "@/lib/storage/mode";
import { inMemoryQueryByEmbedding } from "./in-memory-product-search";
import { parseVector, vectorToSql } from "./vector-math";
import { jsonGetProductsByIds } from "@/lib/storage/json/products";

export type VectorHit = {
  id: string;
  slug: string;
  title: string;
  price_cents: number;
  image_url: string;
  stock: number;
  category: string;
  distance: number;
};

export async function upsertProductEmbedding(
  productId: string,
  embedding: number[],
  complementEmbedding?: number[] | null,
) {
  if (useJsonStorage()) return;
  await query(
    `UPDATE products
     SET embedding = $2::vector,
         complement_embedding = COALESCE($3::vector, complement_embedding)
     WHERE id = $1`,
    [productId, vectorToSql(embedding), complementEmbedding ? vectorToSql(complementEmbedding) : null],
  );
}

export async function queryByEmbedding(
  embedding: number[],
  limit: number,
  excludeIds: string[] = [],
): Promise<VectorHit[]> {
  if (useJsonStorage()) {
    return inMemoryQueryByEmbedding(embedding, limit, excludeIds);
  }
  const vectorSql = vectorToSql(embedding);
  const exclude = excludeIds.length > 0 ? excludeIds : ["00000000-0000-0000-0000-000000000000"];

  try {
    const result = await query<VectorHit & { distance: string }>(
      `SELECT id, slug, title, price_cents, image_url, stock, category,
              (embedding <=> $1::vector) AS distance
       FROM products
       WHERE embedding IS NOT NULL
         AND id != ALL($3::uuid[])
       ORDER BY embedding <=> $1::vector
       LIMIT $2`,
      [vectorSql, limit, exclude],
    );

    return result.rows.map((row) => ({
      ...row,
      distance: Number(row.distance),
    }));
  } catch {
    return queryByEmbeddingInMemory(embedding, limit, excludeIds);
  }
}

async function queryByEmbeddingInMemory(
  embedding: number[],
  limit: number,
  excludeIds: string[],
): Promise<VectorHit[]> {
  const { cosineSimilarity, parseVector: parse } = await import("./vector-math");
  const result = await query<{
    id: string;
    slug: string;
    title: string;
    price_cents: number;
    image_url: string;
    stock: number;
    category: string;
    embedding: string;
  }>(`SELECT id, slug, title, price_cents, image_url, stock, category, embedding::text AS embedding
      FROM products WHERE embedding IS NOT NULL`);

  const scored = result.rows
    .filter((row) => !excludeIds.includes(row.id))
    .map((row) => {
      const vec = parse(row.embedding);
      const sim = vec ? cosineSimilarity(embedding, vec) : 0;
      return { ...row, distance: 1 - sim, similarity: sim };
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);

  return scored.map(({ similarity: _, ...row }) => row);
}

export async function getProductVectors(
  productId: string,
): Promise<{ embedding: number[] | null; complement_embedding: number[] | null }> {
  if (useJsonStorage()) {
    const [product] = await jsonGetProductsByIds([productId]);
    if (!product) {
      return { embedding: null, complement_embedding: null };
    }
    return {
      embedding: product.embedding,
      complement_embedding: product.complement_embedding,
    };
  }
  const result = await query<{
    embedding: string | null;
    complement_embedding: string | null;
  }>(
    `SELECT embedding::text AS embedding, complement_embedding::text AS complement_embedding
     FROM products WHERE id = $1`,
    [productId],
  );
  const row = result.rows[0];
  if (!row) {
    return { embedding: null, complement_embedding: null };
  }
  return {
    embedding: parseVector(row.embedding),
    complement_embedding: parseVector(row.complement_embedding),
  };
}