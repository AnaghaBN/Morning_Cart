import { z } from "zod";

export const cartLineInputSchema = z.object({
  product_id: z.string().uuid(),
  qty: z.number().int().min(1),
});

export const cartUpdateSchema = z.object({
  items: z.array(cartLineInputSchema),
});

export const placeOrderSchema = z.object({
  email: z.string().email(),
});

export type ProductSummary = {
  id: string;
  slug: string;
  title: string;
  price_cents: number;
  image_url: string;
  stock: number;
  score?: number | null;
};

export type SearchResponse = {
  mode: "semantic" | "keyword";
  query: string;
  results: ProductSummary[];
};

export type RelatedPayload = {
  similar: ProductSummary[];
  complements: ProductSummary[];
};