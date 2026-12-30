import { tool } from "@langchain/core/tools";
import { z } from "zod";
import {
  InsufficientStockError,
  placeOrder,
} from "@/lib/domain/order-service";
import { searchProducts } from "@/lib/search/search-service";
import { addToCartBySlug, getCart, setCartLineBySlug } from "./cart-actions";

export const REQUEST_PLACE_ORDER_TOOL = "request_place_order";

export function createAssistantTools(customerId: string) {
  const searchProductsTool = tool(
    async ({ query }) => {
      const result = await searchProducts(query);
      return JSON.stringify({
        mode: result.mode,
        results: result.results.map((r) => ({
          slug: r.slug,
          title: r.title,
          price_cents: r.price_cents,
          stock: r.stock,
          score: r.score,
        })),
      });
    },
    {
      name: "search_products",
      description:
        "Semantic catalog search. Returns product slug, title, price_cents, stock.",
      schema: z.object({
        query: z.string().describe("Natural language search query"),
      }),
    },
  );

  const getCartTool = tool(
    async () => {
      const cart = await getCart(customerId);
      return JSON.stringify(cart);
    },
    {
      name: "get_cart",
      description: "Read the shopper's current cart lines and subtotal.",
      schema: z.object({}),
    },
  );

  const addToCartTool = tool(
    async ({ slug, quantity }) => {
      const cart = await addToCartBySlug(customerId, slug, quantity);
      return JSON.stringify({ ok: true, cart });
    },
    {
      name: "add_to_cart",
      description: "Add quantity of a product by slug to the cart.",
      schema: z.object({
        slug: z.string(),
        quantity: z.number().int().min(1).max(99),
      }),
    },
  );

  const updateCartLineTool = tool(
    async ({ slug, quantity }) => {
      const cart = await setCartLineBySlug(customerId, slug, quantity);
      return JSON.stringify({ ok: true, cart });
    },
    {
      name: "update_cart_line",
      description: "Set line quantity by slug; use 0 to remove the line.",
      schema: z.object({
        slug: z.string(),
        quantity: z.number().int().min(0).max(99),
      }),
    },
  );

  const requestPlaceOrderTool = tool(
    async ({ email }) => {
      const cart = await getCart(customerId);
      if (cart.items.length === 0) {
        return JSON.stringify({ error: "empty_cart" });
      }
      return JSON.stringify({
        status: "awaiting_user_confirmation",
        email,
        subtotal_cents: cart.subtotal_cents,
        items: cart.items.map((i) => ({
          slug: i.slug,
          title: i.title,
          qty: i.qty,
          line_total_cents: i.line_total_cents,
        })),
        message:
          "Order preview ready. The shopper must confirm in the UI before the order is placed.",
      });
    },
    {
      name: REQUEST_PLACE_ORDER_TOOL,
      description:
        "Start checkout: validate cart and request explicit user confirmation before placing the order. Never place an order without this step.",
      schema: z.object({
        email: z.string().email(),
      }),
    },
  );

  return [
    searchProductsTool,
    getCartTool,
    addToCartTool,
    updateCartLineTool,
    requestPlaceOrderTool,
  ];
}

export async function executePlaceOrder(
  customerId: string,
  email: string,
): Promise<{ public_id: string; subtotal_cents: number }> {
  try {
    const order = await placeOrder(customerId, email);
    return {
      public_id: order.public_id,
      subtotal_cents: order.subtotal_cents,
    };
  } catch (e) {
    if (e instanceof InsufficientStockError) {
      throw new Error(`insufficient_stock:${JSON.stringify(e.details)}`);
    }
    if (e instanceof Error && e.message === "empty_cart") {
      throw new Error("empty_cart");
    }
    throw e;
  }
}