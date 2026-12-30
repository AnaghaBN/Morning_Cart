import { mkdir, readFile, rename, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import type { ProductRow } from "@/lib/repositories/product-repository";
import {
  catalogDocument,
  complementQueryTemplate,
  embedText,
} from "@/lib/search/embedder";
import type { JsonState } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const STATE_PATH = path.join(DATA_DIR, "state.json");

let cached: JsonState | null = null;

export async function loadJsonState(): Promise<JsonState> {
  if (cached) return cached;
  await mkdir(DATA_DIR, { recursive: true });

  try {
    const raw = await readFile(STATE_PATH, "utf8");
    cached = JSON.parse(raw) as JsonState;
    return cached;
  } catch {
    cached = await bootstrapState();
    await persistJsonState(cached);
    return cached;
  }
}

export async function persistJsonState(state: JsonState): Promise<void> {
  cached = state;
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = `${STATE_PATH}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2), "utf8");
  await rename(tmp, STATE_PATH);
}

export async function updateJsonState(
  mutator: (state: JsonState) => void,
): Promise<JsonState> {
  const state = structuredClone(await loadJsonState());
  mutator(state);
  await persistJsonState(state);
  return state;
}

async function bootstrapState(): Promise<JsonState> {
  const catalogPath = path.join(process.cwd(), "scripts", "catalog.json");
  const catalog = JSON.parse(await readFile(catalogPath, "utf8")) as Array<{
    slug: string;
    title: string;
    description: string;
    price_cents: number;
    stock: number;
    category: string;
    tags: string[];
    complement_slugs?: string[];
  }>;

  const slugToId = new Map<string, string>();
  const products: ProductRow[] = [];

  for (const item of catalog) {
    const id = randomUUID();
    slugToId.set(item.slug, id);
    const doc = catalogDocument(item);
    const complementText = complementQueryTemplate(item);
    const [embedding, complement_embedding] = await Promise.all([
      embedText(doc),
      embedText(complementText),
    ]);

    products.push({
      id,
      slug: item.slug,
      title: item.title,
      description: item.description,
      price_cents: item.price_cents,
      stock: item.stock,
      image_url: "/images/placeholder.svg",
      category: item.category,
      tags: item.tags,
      complement_product_ids: [],
      complement_query_text: complementText,
      embedding,
      complement_embedding,
    });
  }

  for (const product of products) {
    const item = catalog.find((c) => c.slug === product.slug);
    if (!item?.complement_slugs?.length) continue;
    product.complement_product_ids = item.complement_slugs
      .map((s) => slugToId.get(s))
      .filter((id): id is string => Boolean(id));
  }

  products.sort((a, b) => a.title.localeCompare(b.title));

  return { products, carts: {}, orders: [] };
}

export function getProductByIdSync(state: JsonState, id: string): ProductRow | undefined {
  return state.products.find((p) => p.id === id);
}