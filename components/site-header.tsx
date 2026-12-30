import Link from "next/link";
import { AssistantNavLink } from "@/components/assistant/assistant-nav-link";

export function SiteHeader() {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
        <Link href="/" className="text-lg font-semibold text-amber-900">
          Morning Cart
        </Link>
        <nav className="flex gap-4 text-sm font-medium text-stone-700">
          <Link href="/search">Search</Link>
          <Link href="/cart">Cart</Link>
          <Link href="/orders">Orders</Link>
          <AssistantNavLink />
        </nav>
      </div>
    </header>
  );
}