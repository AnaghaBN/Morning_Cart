import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();
process.env.STORAGE = process.env.STORAGE ?? "json";

import { loadJsonState } from "../lib/storage/json/state";

async function main() {
  const state = await loadJsonState();
  console.log(
    `JSON store ready: ${state.products.length} products (data/state.json)`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});