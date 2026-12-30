import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { listProducts, toSummary } from "@/lib/repositories/product-repository";

export default async function HomePage() {
  let products: ReturnType<typeof toSummary>[] = [];
  try {
    const rows = await listProducts(8);
    products = rows.map((p) => toSummary(p));
  } catch {
    products = [];
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <section className="mb-12 rounded-2xl bg-amber-900 px-8 py-12 text-white">
        <h1 className="text-3xl font-semibold tracking-tight">
          Discover your morning ritual
        </h1>
        <p className="mt-3 max-w-xl text-amber-100">
          Natural language search, similar picks, and AI-suggested pairings — then
          checkout in one flow.
        </p>
        <form action="/search" method="get" className="mt-6 flex max-w-lg gap-2">
          <input
            name="q"
            type="search"
            placeholder="fruity pour over for camping…"
            className="flex-1 rounded-lg border-0 px-4 py-2 text-stone-900"
          />
          <button
            type="submit"
            className="rounded-lg bg-white px-4 py-2 font-medium text-amber-900"
          >
            Search
          </button>
        </form>
      </section>

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold">Featured</h2>
        <Link href="/search" className="text-sm text-amber-800 hover:underline">
          Browse all
        </Link>
      </div>
      {products.length === 0 ? (
        <p className="text-stone-600">
          Catalog unavailable. Start Postgres, run{" "}
          <code className="text-sm">npm run db:migrate</code> and{" "}
          <code className="text-sm">npm run db:seed</code>.
        </p>
      ) : (
        <FeaturedGrid products={products} />
      )}
    </div>
  );
}

function FeaturedGrid({ products }: { products: ReturnType<typeof toSummary>[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
