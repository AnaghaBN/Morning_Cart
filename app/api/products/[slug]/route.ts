import { NextResponse } from "next/server";
import { getRelated } from "@/lib/discovery/discovery-service";
import { getProductBySlug, toSummary } from "@/lib/repositories/product-repository";

type Params = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { slug } = await params;
  try {
    const product = await getProductBySlug(slug);
    if (!product) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const related = await getRelated(slug);

    return NextResponse.json({
      id: product.id,
      slug: product.slug,
      title: product.title,
      description: product.description,
      price_cents: product.price_cents,
      stock: product.stock,
      image_url: product.image_url,
      category: product.category,
      tags: product.tags,
      related: related ?? { similar: [], complements: [] },
      summary: toSummary(product),
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "product_failed" }, { status: 500 });
  }
}