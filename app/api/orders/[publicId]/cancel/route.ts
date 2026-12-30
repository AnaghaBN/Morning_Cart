import { NextRequest, NextResponse } from "next/server";
import { cancelOrder } from "@/lib/domain/order-service";
import { getCustomerId } from "@/lib/http/customer-id";

type Params = { params: Promise<{ publicId: string }> };

export async function POST(request: NextRequest, { params }: Params) {
  const customerId = getCustomerId(request);
  if (!customerId) {
    return NextResponse.json({ error: "missing_customer_id" }, { status: 400 });
  }

  const { publicId } = await params;
  try {
    const result = await cancelOrder(publicId, customerId);
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof Error && e.message === "not_found") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    console.error(e);
    return NextResponse.json({ error: "cancel_failed" }, { status: 500 });
  }
}