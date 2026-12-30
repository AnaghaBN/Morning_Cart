import { readFileSync } from "fs";
import path from "path";
import pg from "pg";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

type CatalogItem = {
  slug: string;
  title: string;
  description: string;
  price_cents: number;
  stock: number;
  image_url: string;
  category: string;
  tags: string[];
  complement_slugs?: string[];
};

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  const catalogPath = path.join(process.cwd(), "scripts/catalog.json");
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8")) as CatalogItem[];

  const pool = new pg.Pool({ connectionString });

  await pool.query("TRUNCATE order_lines, orders, carts, products RESTART IDENTITY CASCADE");

  const slugToId = new Map<string, string>();

  for (const item of catalog) {
    const result = await pool.query<{ id: string }>(
      `INSERT INTO products (slug, title, description, price_cents, stock, image_url, category, tags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        item.slug,
        item.title,
        item.description,
        item.price_cents,
        item.stock,
        "/images/placeholder.svg",
        item.category,
        item.tags,
      ],
    );
    slugToId.set(item.slug, result.rows[0]!.id);
  }

  for (const item of catalog) {
    if (!item.complement_slugs?.length) continue;
    const ids = item.complement_slugs
      .map((s) => slugToId.get(s))
      .filter((id): id is string => Boolean(id));
    await pool.query(`UPDATE products SET complement_product_ids = $2 WHERE slug = $1`, [
      item.slug,
      ids,
    ]);
  }

  await pool.end();
  console.log(`Seeded ${catalog.length} products`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});