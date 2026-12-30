import { createHash } from "crypto";
import { embeddingDimensions } from "./vector-math";

export class EmbedderUnavailable extends Error {
  constructor(message = "Embedding provider unavailable") {
    super(message);
    this.name = "EmbedderUnavailable";
  }
}

function localHashEmbedding(text: string): number[] {
  const dims = embeddingDimensions();
  const vec = new Array<number>(dims).fill(0);
  const tokens = text.toLowerCase().split(/\W+/).filter(Boolean);
  for (const token of tokens) {
    const hash = createHash("sha256").update(token).digest();
    for (let i = 0; i < dims; i++) {
      const byte = hash[i % hash.length]!;
      const sign = hash[(i + 7) % hash.length]! % 2 === 0 ? 1 : -1;
      vec[i]! += sign * (byte / 255);
    }
  }
  let norm = 0;
  for (const v of vec) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return vec.map((v) => v / norm);
}

async function openAiEmbedding(text: string): Promise<number[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.EMBEDDING_MODEL ?? "text-embedding-3-small";
  if (!apiKey) {
    throw new EmbedderUnavailable();
  }

  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, input: text }),
  });

  if (!res.ok) {
    throw new EmbedderUnavailable(`OpenAI embeddings failed: ${res.status}`);
  }

  const body = (await res.json()) as {
    data: Array<{ embedding: number[] }>;
  };
  return body.data[0]!.embedding;
}

/** Embeds text using OpenAI when configured; otherwise deterministic local vectors for dev. */
export async function embedText(text: string): Promise<number[]> {
  if (process.env.OPENAI_API_KEY) {
    try {
      return await openAiEmbedding(text);
    } catch (e) {
      if (e instanceof EmbedderUnavailable) throw e;
      throw new EmbedderUnavailable();
    }
  }
  return localHashEmbedding(text);
}

export function catalogDocument(product: {
  title: string;
  description: string;
  category: string;
  tags: string[];
}): string {
  return [product.title, product.description, product.category, product.tags.join(" ")]
    .filter(Boolean)
    .join(". ");
}

export function complementQueryTemplate(product: {
  title: string;
  description: string;
  category: string;
}): string {
  const snippet = product.description.slice(0, 200);
  return `Items and accessories that pair well with ${product.title}. Category: ${product.category}. ${snippet}`;
}