import { NextRequest, NextResponse } from "next/server";
import { getOrder } from "@/lib/domain/order-service";
import { getCustomerId } from "@/lib/http/customer-id";

type Params = { params: Promise<{ publicId: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const customerId = getCustomerId(request);
  if (!customerId) {
    return NextResponse.json({ error: "missing_customer_id" }, { status: 400 });
  }

  const { publicId } = await params;
  try {
    const order = await getOrder(publicId, customerId);
    if (!order) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json(order);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "order_failed" }, { status: 500 });
  }
}