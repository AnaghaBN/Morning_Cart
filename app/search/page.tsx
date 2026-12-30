import { ProductCard } from "@/components/product-card";
import { searchProducts } from "@/lib/search/search-service";
import type { SearchResponse } from "@/lib/types/schemas";

type Props = {
  searchParams: Promise<{ q?: string }>;
};

export default async function SearchPage({ searchParams }: Props) {
  const { q = "" } = await searchParams;
  const query = q.trim();

  let result: SearchResponse = { mode: "keyword", query, results: [] };
  if (query) {
    try {
      result = await searchProducts(query);
    } catch {
      result = { mode: "keyword", query, results: [] };
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-semibold mb-4">Search</h1>
      <form action="/search" method="get" className="mb-6 flex gap-2 max-w-xl">
        <input
          name="q"
          defaultValue={query}
          placeholder="Describe what you want…"
          className="flex-1 rounded-lg border border-stone-300 px-3 py-2"
        />
        <button
          type="submit"
          className="rounded-lg bg-amber-800 px-4 py-2 text-white text-sm font-medium"
        >
          Search
        </button>
      </form>

      {query && (
        <p className="text-sm text-stone-500 mb-4">
          Mode:{" "}
          <span className="font-medium text-stone-700">{result.mode}</span>
          {result.mode === "keyword" && (
            <span className="ml-2 text-amber-700">(degraded — embeddings off or empty index)</span>
          )}
        </p>
      )}

      {!query ? (
        <p className="text-stone-600">Enter a natural language query above.</p>
      ) : result.results.length === 0 ? (
        <p className="text-stone-600">
          No results found for &ldquo;{query}&rdquo;. Try different words.
        </p>
      ) : (
        <SearchResultsGrid results={result.results} mode={result.mode} />
      )}
    </div>
  );
}

function SearchResultsGrid({
  results,
  mode,
}: {
  results: SearchResponse["results"];
  mode: SearchResponse["mode"];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {results.map((p) => (
        <ProductCard key={p.id} product={p} mode={mode} />
      ))}
    </div>
  );
}