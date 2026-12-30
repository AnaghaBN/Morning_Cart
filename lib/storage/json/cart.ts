import type { JsonCartItem } from "./types";
import { loadJsonState, updateJsonState } from "./state";

export async function jsonGetCartItems(customerId: string): Promise<JsonCartItem[]> {
  const state = await loadJsonState();
  return state.carts[customerId] ?? [];
}

export async function jsonSetCartItems(
  customerId: string,
  items: JsonCartItem[],
): Promise<void> {
  await updateJsonState((state) => {
    if (items.length === 0) {
      delete state.carts[customerId];
    } else {
      state.carts[customerId] = items;
    }
  });
}

export async function jsonClearCart(customerId: string): Promise<void> {
  await updateJsonState((state) => {
    delete state.carts[customerId];
  });
}