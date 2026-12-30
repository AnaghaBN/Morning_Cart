import { NextRequest, NextResponse } from "next/server";
import { InsufficientStockError } from "@/lib/domain/errors";
import { listOrders, placeOrder } from "@/lib/domain/order-service";
import { getCustomerId } from "@/lib/http/customer-id";
import { placeOrderSchema } from "@/lib/types/schemas";

export async function GET(request: NextRequest) {
  const customerId = getCustomerId(request);
  if (!customerId) {
    return NextResponse.json({ error: "missing_customer_id" }, { status: 400 });
  }
  try {
    const orders = await listOrders(customerId);
    return NextResponse.json(orders);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "orders_failed" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const customerId = getCustomerId(request);
  if (!customerId) {
    return NextResponse.json({ error: "missing_customer_id" }, { status: 400 });
  }

  try {
    const body = placeOrderSchema.parse(await request.json());
    const order = await placeOrder(customerId, body.email);
    return NextResponse.json(order, { status: 201 });
  } catch (e) {
    if (e instanceof InsufficientStockError) {
      return NextResponse.json(
        { error: "insufficient_stock", details: e.details },
        { status: 409 },
      );
    }
    if (e instanceof Error && e.message === "empty_cart") {
      return NextResponse.json({ error: "empty_cart" }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: "order_failed" }, { status: 500 });
  }
}