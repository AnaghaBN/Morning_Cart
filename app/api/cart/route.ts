import { NextRequest, NextResponse } from "next/server";
import {
  CartValidationError,
  getCart,
  replaceCart,
} from "@/lib/domain/cart-service";
import { getCustomerId } from "@/lib/http/customer-id";
import { cartUpdateSchema } from "@/lib/types/schemas";

export async function GET(request: NextRequest) {
  const customerId = getCustomerId(request);
  if (!customerId) {
    return NextResponse.json(
      { error: "missing_customer_id", message: "Set X-Customer-Id header" },
      { status: 400 },
    );
  }
  try {
    const cart = await getCart(customerId);
    return NextResponse.json(cart);
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "cart_failed" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const customerId = getCustomerId(request);
  if (!customerId) {
    return NextResponse.json(
      { error: "missing_customer_id", message: "Set X-Customer-Id header" },
      { status: 400 },
    );
  }

  try {
    const body = cartUpdateSchema.parse(await request.json());
    const cart = await replaceCart(customerId, body.items);
    return NextResponse.json(cart);
  } catch (e) {
    if (e instanceof CartValidationError) {
      return NextResponse.json(
        {
          error: "cart_validation",
          message: e.message,
          details: e.details,
        },
        { status: 400 },
      );
    }
    console.error(e);
    return NextResponse.json({ error: "cart_failed" }, { status: 500 });
  }
}