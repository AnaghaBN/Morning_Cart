import { NextResponse } from "next/server";
import { listProducts, toSummary } from "@/lib/repositories/product-repository";

export async function GET() {
  try {
    const products = await listProducts();
    return NextResponse.json({
      products: products.map((p) => toSummary(p)),
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "catalog_failed" }, { status: 500 });
  }
}