import Link from "next/link";
import { formatMoney } from "@/lib/client/api";
import type { ProductSummary } from "@/lib/types/schemas";

type Props = {
  product: ProductSummary;
  mode?: "semantic" | "keyword" | null;
};

export function ProductCard({ product, mode }: Props) {
  return (
    <Link
      href={`/products/${product.slug}`}
      className="block rounded-xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-amber-600 hover:shadow-md"
    >
      <div className="mb-3 flex h-32 items-center justify-center rounded-lg bg-stone-100 text-stone-400 text-sm">
        {product.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image_url}
            alt=""
            className="h-full w-full object-contain p-4"
          />
        ) : (
          "No image"
        )}
      </div>
      <h3 className="font-medium text-stone-900 line-clamp-2">{product.title}</h3>
      <p className="mt-1 text-amber-800 font-semibold">
        {formatMoney(product.price_cents)}
      </p>
      <p className="text-xs text-stone-500 mt-1">
        {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
      </p>
      {mode && product.score != null && (
        <p className="text-xs text-stone-400 mt-1">
          relevance {(product.score * 100).toFixed(0)}%
        </p>
      )}
    </Link>
  );
}