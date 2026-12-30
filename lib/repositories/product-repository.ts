import { query } from "@/lib/db/pool";
import { parseVector } from "@/lib/search/vector-math";
import { useJsonStorage } from "@/lib/storage/mode";
import {
  jsonGetProductBySlug,
  jsonGetProductsByIds,
  jsonListProducts,
} from "@/lib/storage/json/products";

export type ProductRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  price_cents: number;
  stock: number;
  image_url: string;
  category: string;
  tags: string[];
  complement_product_ids: string[];
  complement_query_text: string | null;
  embedding: number[] | null;
  complement_embedding: number[] | null;
};

type ProductDbRow = Omit<ProductRow, "embedding" | "complement_embedding"> & {
  embedding: string | null;
  complement_embedding: string | null;
};

function mapRow(row: ProductDbRow): ProductRow {
  return {
    ...row,
    embedding: parseVector(row.embedding),
    complement_embedding: parseVector(row.complement_embedding),
  };
}

export async function listProducts(limit = 48): Promise<ProductRow[]> {
  if (useJsonStorage()) return jsonListProducts(limit);
  const result = await query<ProductDbRow>(
    `SELECT id, slug, title, description, price_cents, stock, image_url, category, tags,
            complement_product_ids, complement_query_text,
            embedding::text AS embedding, complement_embedding::text AS complement_embedding
     FROM products ORDER BY title LIMIT $1`,
    [limit],
  );
  return result.rows.map(mapRow);
}

export async function getProductBySlug(slug: string): Promise<ProductRow | null> {
  if (useJsonStorage()) return jsonGetProductBySlug(slug);
  const result = await query<ProductDbRow>(
    `SELECT id, slug, title, description, price_cents, stock, image_url, category, tags,
            complement_product_ids, complement_query_text,
            embedding::text AS embedding, complement_embedding::text AS complement_embedding
     FROM products WHERE slug = $1`,
    [slug],
  );
  const row = result.rows[0];
  return row ? mapRow(row) : null;
}

export async function getProductsByIds(ids: string[]): Promise<ProductRow[]> {
  if (ids.length === 0) return [];
  if (useJsonStorage()) return jsonGetProductsByIds(ids);
  const result = await query<ProductDbRow>(
    `SELECT id, slug, title, description, price_cents, stock, image_url, category, tags,
            complement_product_ids, complement_query_text,
            embedding::text AS embedding, complement_embedding::text AS complement_embedding
     FROM products WHERE id = ANY($1::uuid[])`,
    [ids],
  );
  return result.rows.map(mapRow);
}

export function toSummary(product: ProductRow, score?: number | null) {
  return {
    id: product.id,
    slug: product.slug,
    title: product.title,
    price_cents: product.price_cents,
    image_url: product.image_url,
    stock: product.stock,
    score: score ?? null,
  };
}