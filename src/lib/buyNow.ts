import type { CartItem } from "@/context/CartContext";

// While a "Buy Now" is in progress the rest of the cart waits here, so the
// buyer pays for just that one product. Its presence marks a Buy Now as active.
const SAVED_ITEMS_KEY = "biMarketplace.buyNowSavedItems";

const isSavedItem = (value: unknown): value is CartItem =>
  typeof value === "object" &&
  value !== null &&
  "quantity" in value &&
  typeof value.quantity === "number" &&
  Number.isInteger(value.quantity) &&
  value.quantity > 0 &&
  "product" in value &&
  typeof value.product === "object" &&
  value.product !== null &&
  "id" in value.product &&
  typeof value.product.id === "number" &&
  "name" in value.product &&
  typeof value.product.name === "string" &&
  "price" in value.product &&
  typeof value.product.price === "string";

export const isBuyNowActive = () => localStorage.getItem(SAVED_ITEMS_KEY) !== null;

export const readSavedItems = (): CartItem[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SAVED_ITEMS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isSavedItem) : [];
  } catch {
    return [];
  }
};

export const writeSavedItems = (items: CartItem[]) => {
  localStorage.setItem(SAVED_ITEMS_KEY, JSON.stringify(items));
};

export const clearBuyNow = () => {
  localStorage.removeItem(SAVED_ITEMS_KEY);
};

/** Adds `extra` to `base`, summing the quantity when a product is in both. */
export const combineItems = (base: CartItem[], extra: CartItem[]): CartItem[] => {
  const combined = base.map((item) => ({ ...item }));
  for (const item of extra) {
    const match = combined.find(({ product }) => product.id === item.product.id);
    if (match) match.quantity += item.quantity;
    else combined.push({ ...item });
  }
  return combined;
};
