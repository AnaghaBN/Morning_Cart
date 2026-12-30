export class InsufficientStockError extends Error {
  details: Array<{ slug: string; requested: number; available: number }>;

  constructor(
    details: Array<{ slug: string; requested: number; available: number }>,
  ) {
    super("insufficient_stock");
    this.name = "InsufficientStockError";
    this.details = details;
  }
}