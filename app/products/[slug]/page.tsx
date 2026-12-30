import { ProductCard } from "@/components/product-card";
import { AddToCartButton } from "@/components/add-to-cart-button";
import { getRelated } from "@/lib/discovery/discovery-service";
import { getProductBySlug } from "@/lib/repositories/product-repository";
import { formatMoney } from "@/lib/client/api";
import type { ProductSummary } from "@/lib/types/schemas";
import { notFound } from "next/navigation";

type Props = { params: Promise<{ slug: string }> };

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;

  let product: Awaited<ReturnType<typeof getProductBySlug>> = null;
  let related = { similar: [] as ProductSummary[], complements: [] as ProductSummary[] };

  try {
    product = await getProductBySlug(slug);
    if (product) {
      const rel = await getRelated(slug);
      if (rel) related = rel;
    }
  } catch {
    product = null;
  }

  if (!product) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <section className="grid gap-8 lg:grid-cols-2">
        <div className="flex min-h-64 items-center justify-center rounded-2xl bg-white border border-stone-200 p-8">
          {product.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.image_url}
              alt={product.title}
              className="max-h-72 object-contain"
            />
          ) : (
            <span className="text-stone-400">No image</span>
          )}
        </div>
        <div>
          <p className="text-sm uppercase tracking-wide text-amber-800">{product.category}</p>
          <h1 className="mt-2 text-3xl font-semibold">{product.title}</h1>
          <p className="mt-4 text-2xl font-semibold text-amber-900">
            {formatMoney(product.price_cents)}
          </p>
          <p className="mt-2 text-sm text-stone-600">
            {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
          </p>
          <p className="mt-6 text-stone-700 leading-relaxed">{product.description}</p>
          <AddToCartButton
            productId={product.id}
            disabled={product.stock < 1}
            className="mt-8"
          />
        </div>
      </section>

      {related.similar.length > 0 && (
        <RelatedSection title="Similar" products={related.similar} />
      )}
      {related.complements.length > 0 && (
        <RelatedSection title="Goes well with" products={related.complements} />
      )}
    </div>
  );
}

function RelatedSection({
  title,
  products,
}: {
  title: string;
  products: ProductSummary[];
}) {
  return (
    <section className="mt-14">
      <h2 className="text-xl font-semibold mb-4">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </section>
  );
}