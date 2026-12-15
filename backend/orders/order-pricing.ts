/**
 * Server-authoritative order pricing from catalog snapshots.
 * Never accept product names, prices, currency, fees, discounts, or totals from clients.
 */
export type RequestedOrderLine = { productId: string; quantity: number };
export type CatalogPriceProduct = {
  id: string;
  merchantId: string;
  name: string;
  currency: string;
  priceMinor: bigint;
  status: string;
  available: boolean;
};
export type OrderPriceInput = {
  merchantId: string;
  currency: string;
  requestedLines: RequestedOrderLine[];
  catalogProducts: CatalogPriceProduct[];
  deliveryFeeMinor: bigint;
  discountMinor: bigint;
};
export type OrderPriceResult =
  | { valid: true; currency: string; items: { productId: string; productName: string; quantity: number; unitPriceMinor: bigint; lineTotalMinor: bigint }[]; subtotalMinor: bigint; deliveryFeeMinor: bigint; discountMinor: bigint; totalMinor: bigint }
  | { valid: false; code: "INVALID_CURRENCY" | "INVALID_FEES" | "INVALID_ITEMS" | "INVALID_QUANTITY" | "DUPLICATE_PRODUCT" | "PRODUCT_NOT_FOUND" | "PRODUCT_UNAVAILABLE" | "WRONG_MERCHANT" | "CURRENCY_MISMATCH" | "INVALID_PRICE" | "DISCOUNT_EXCEEDS_TOTAL" };

export function calculateAuthoritativeOrderPrice(input: OrderPriceInput): OrderPriceResult {
  if (!/^[A-Z]{3}$/.test(input.currency)) return { valid: false, code: "INVALID_CURRENCY" };
  if (input.deliveryFeeMinor < BigInt(0) || input.discountMinor < BigInt(0)) return { valid: false, code: "INVALID_FEES" };
  if (!Array.isArray(input.requestedLines) || input.requestedLines.length < 1 || input.requestedLines.length > 50) {
    return { valid: false, code: "INVALID_ITEMS" };
  }
  const products = new Map<string, CatalogPriceProduct>();
  for (const product of input.catalogProducts) {
    if (products.has(product.id)) return { valid: false, code: "INVALID_ITEMS" };
    products.set(product.id, product);
  }
  const seen = new Set<string>();
  const items: { productId: string; productName: string; quantity: number; unitPriceMinor: bigint; lineTotalMinor: bigint }[] = [];
  let subtotalMinor = BigInt(0);
  for (const line of input.requestedLines) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) {
      return { valid: false, code: "INVALID_QUANTITY" };
    }
    if (seen.has(line.productId)) return { valid: false, code: "DUPLICATE_PRODUCT" };
    seen.add(line.productId);
    const product = products.get(line.productId);
    if (!product) return { valid: false, code: "PRODUCT_NOT_FOUND" };
    if (product.merchantId !== input.merchantId) return { valid: false, code: "WRONG_MERCHANT" };
    if (product.status !== "ACTIVE" || !product.available) return { valid: false, code: "PRODUCT_UNAVAILABLE" };
    if (product.currency !== input.currency) return { valid: false, code: "CURRENCY_MISMATCH" };
    if (product.priceMinor < BigInt(0) || product.name.trim().length === 0) {
      return { valid: false, code: "INVALID_PRICE" };
    }
    const lineTotalMinor = product.priceMinor * BigInt(line.quantity);
    subtotalMinor += lineTotalMinor;
    items.push({ productId: product.id, productName: product.name, quantity: line.quantity, unitPriceMinor: product.priceMinor, lineTotalMinor });
  }
  const grossMinor = subtotalMinor + input.deliveryFeeMinor;
  if (input.discountMinor > grossMinor) return { valid: false, code: "DISCOUNT_EXCEEDS_TOTAL" };
  return {
    valid: true, currency: input.currency, items, subtotalMinor,
    deliveryFeeMinor: input.deliveryFeeMinor, discountMinor: input.discountMinor,
    totalMinor: grossMinor - input.discountMinor,
  };
}
