import pg from "pg";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import {
  catalogDocument,
  complementQueryTemplate,
  embedText,
} from "../lib/search/embedder";
import { vectorToSql } from "../lib/search/vector-math";
import { refreshSearchVector } from "../lib/search/keyword-index";

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  const pool = new pg.Pool({ connectionString });
  const products = await pool.query<{
    id: string;
    title: string;
    description: string;
    category: string;
    tags: string[];
  }>(`SELECT id, title, description, category, tags FROM products`);

  for (const product of products.rows) {
    const catalogText = catalogDocument(product);
    const complementText = complementQueryTemplate(product);
    const [embedding, complementEmbedding] = await Promise.all([
      embedText(catalogText),
      embedText(complementText),
    ]);

    await pool.query(
      `UPDATE products
       SET embedding = $2::vector,
           complement_query_text = $3,
           complement_embedding = $4::vector
       WHERE id = $1`,
      [
        product.id,
        vectorToSql(embedding),
        complementText,
        vectorToSql(complementEmbedding),
      ],
    );

    await refreshSearchVector(product.id);
    console.log(`Indexed ${product.title}`);
  }

  await pool.end();
  console.log("Embed index complete");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});