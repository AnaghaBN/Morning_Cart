import { query } from "@/lib/db/pool";
import { jsonGetAllProducts } from "@/lib/storage/json/products";
import { useJsonStorage } from "@/lib/storage/mode";
import { isStrongKeywordMatch } from "./keyword-match";
import { inMemorySearchByKeyword } from "./in-memory-product-search";

export type KeywordHit = {
  id: string;
  slug: string;
  title: string;
  price_cents: number;
  image_url: string;
  stock: number;
};

export async function searchByKeyword(
  q: string,
  limit: number,
  excludeIds: string[] = [],
): Promise<KeywordHit[]> {
  if (useJsonStorage()) {
    return inMemorySearchByKeyword(q, limit, excludeIds);
  }
  const exclude = excludeIds.length > 0 ? excludeIds : ["00000000-0000-0000-0000-000000000000"];

  const result = await query<KeywordHit>(
    `SELECT id, slug, title, price_cents, image_url, stock
     FROM products
     WHERE id != ALL($3::uuid[])
       AND (
         search_vector @@ plainto_tsquery('english', $1)
         OR title ILIKE '%' || $2 || '%'
         OR description ILIKE '%' || $2 || '%'
       )
     ORDER BY ts_rank(search_vector, plainto_tsquery('english', $1)) DESC
     LIMIT $4`,
    [q, q.replace(/[%_]/g, ""), exclude, limit],
  );

  return result.rows;
}

/** Product ids with the query in title, category, or tags (used to gate semantic noise). */
export async function strongKeywordMatchIds(q: string): Promise<Set<string>> {
  const needle = q.trim().replace(/[%_]/g, "");
  if (!needle) return new Set();

  if (useJsonStorage()) {
    const products = await jsonGetAllProducts();
    const ids = products
      .filter((p) =>
        isStrongKeywordMatch(
          { title: p.title, category: p.category, tags: p.tags },
          q,
        ),
      )
      .map((p) => p.id);
    return new Set(ids);
  }

  const result = await query<{ id: string }>(
    `SELECT id FROM products
     WHERE title ILIKE '%' || $1 || '%'
        OR category ILIKE '%' || $1 || '%'
        OR EXISTS (
          SELECT 1 FROM unnest(tags) AS t(tag)
          WHERE t.tag ILIKE '%' || $1 || '%'
        )`,
    [needle],
  );

  return new Set(result.rows.map((r) => r.id));
}

export async function refreshSearchVector(productId: string) {
  if (useJsonStorage()) return;
  await query(
    `UPDATE products SET search_vector =
       to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(category, '') || ' ' || array_to_string(tags, ' '))
     WHERE id = $1`,
    [productId],
  );
}