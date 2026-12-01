"use client";

import React, { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { Product } from "@/lib/products";

interface CartItem {
  product: Product;
  quantity: number;
}

const CART_STORAGE_KEY = "biMarketplace.guestCart";
const CART_UPDATED_EVENT = "biMarketplace.guestCartUpdated";

const isStoredCartItem = (value: unknown): value is CartItem => {
  if (typeof value !== "object" || value === null || !("product" in value) || !("quantity" in value)) {
    return false;
  }
  const { product, quantity } = value;
  return (
    typeof quantity === "number" &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    typeof product === "object" &&
    product !== null &&
    "id" in product &&
    typeof product.id === "number" &&
    "name" in product &&
    typeof product.name === "string" &&
    "price" in product &&
    typeof product.price === "string" &&
    "seller" in product &&
    typeof product.seller === "object" &&
    product.seller !== null &&
    "id" in product.seller &&
    typeof product.seller.id === "number" &&
    "username" in product.seller &&
    typeof product.seller.username === "string"
  );
};

const subscribeToCart = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(CART_UPDATED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CART_UPDATED_EVENT, onChange);
  };
};

const getCartSnapshot = () =>
  `loaded:${localStorage.getItem(CART_STORAGE_KEY) ?? "[]"}`;

const getServerCartSnapshot = () => "loading";

const saveCart = (items: CartItem[]) => {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(CART_UPDATED_EVENT));
};

interface CartContextType {
  items: CartItem[];
  isReady: boolean;
  addToCart: (product: Product, quantity?: number) => void;
  removeFromCart: (productId: number) => void;
  clearCart: () => void;
  itemCount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider = ({ children }: { children: React.ReactNode }) => {
  const snapshot = useSyncExternalStore(
    subscribeToCart,
    getCartSnapshot,
    getServerCartSnapshot,
  );
  const isReady = snapshot !== "loading";
  const items = useMemo(() => {
    if (!isReady) return [];
    try {
      const parsed: unknown = JSON.parse(snapshot.slice("loaded:".length));
      if (!Array.isArray(parsed) || !parsed.every(isStoredCartItem)) {
        throw new Error("Saved cart contains invalid items.");
      }
      return parsed;
    } catch (error) {
      console.error("Could not restore the saved cart:", error);
      return [];
    }
  }, [isReady, snapshot]);

  const addToCart = (product: Product, quantity: number = 1) => {
    const existing = items.find((item) => item.product.id === product.id);
    const nextItems = existing
      ? items.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + quantity }
            : item
        )
      : [...items, { product, quantity }];
    saveCart(nextItems);
  };

  const removeFromCart = (productId: number) => {
    saveCart(items.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => {
    saveCart([]);
  };

  const itemCount = items.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <CartContext.Provider value={{ items, isReady, addToCart, removeFromCart, clearCart, itemCount }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
};
