import { readFileSync } from "fs";
import path from "path";
import pg from "pg";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }

  const sql = readFileSync(path.join(process.cwd(), "lib/db/schema.sql"), "utf8");
  const pool = new pg.Pool({ connectionString });
  await pool.query(sql);
  await pool.end();
  console.log("Migration complete");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});