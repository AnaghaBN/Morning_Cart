import { NextRequest, NextResponse } from "next/server";
import { searchProducts } from "@/lib/search/search-service";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") ?? "";
  try {
    const result = await searchProducts(q);
    return NextResponse.json(result);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "search_failed" }, { status: 500 });
  }
}