"use client";

import React, { createContext, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { Product } from "@/lib/products";
import { combineItems, readSavedItems, writeSavedItems } from "@/lib/buyNow";

type CartSeller = Pick<Product["seller"], "username" | "avatar" | "avatar_url">;

export type CartProduct = Pick<Product, "id" | "name" | "price" | "image_url" | "stock_quantity"> & {
  seller?: CartSeller;
};

export interface CartItem {
  product: CartProduct;
  quantity: number;
}

const CART_STORAGE_KEY = "biMarketplace.guestCart";
const CART_UPDATED_EVENT = "biMarketplace.guestCartUpdated";

interface StoredCartItem {
  product: {
    id: number;
    name: string;
    price: string | number;
    image_url?: string | null;
    seller?: CartSeller;
    stock_quantity?: number | null;
  };
  quantity: number;
}

const isStoredCartSeller = (value: unknown): value is CartSeller =>
  typeof value === "object" &&
  value !== null &&
  "username" in value &&
  typeof value.username === "string" &&
  (!("avatar" in value) ||
    typeof value.avatar === "string" ||
    value.avatar === null ||
    value.avatar === undefined) &&
  (!("avatar_url" in value) ||
    typeof value.avatar_url === "string" ||
    value.avatar_url === null ||
    value.avatar_url === undefined);

const isStoredCartItem = (value: unknown): value is StoredCartItem => {
  if (typeof value !== "object" || value === null || !("product" in value) || !("quantity" in value)) {
    return false;
  }
  const { product, quantity } = value;
  if (typeof product !== "object" || product === null) return false;
  return (
    typeof quantity === "number" &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    "id" in product &&
    typeof product.id === "number" &&
    "name" in product &&
    typeof product.name === "string" &&
    "price" in product &&
    (typeof product.price === "string" || typeof product.price === "number") &&
    (!("image_url" in product) ||
      typeof product.image_url === "string" ||
      product.image_url === null ||
      product.image_url === undefined) &&
    (!("seller" in product) ||
      product.seller === undefined ||
      isStoredCartSeller(product.seller))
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
  isCartOpen: boolean;
  addToCart: (product: CartProduct, quantity?: number) => void;
  /** Checks out just this product. The rest of the cart is set aside and comes back afterwards. */
  buyNow: (product: CartProduct, quantity?: number) => void;
  updateQuantity: (productId: number, quantity: number) => void;
  replaceItems: (items: CartItem[]) => void;
  removeFromCart: (productId: number) => void;
  clearCart: () => void;
  /** Opens the cart. With `checkout: true` it moves straight to the delivery and payment step. */
  openCart: (options?: { checkout?: boolean }) => void;
  closeCart: () => void;
  /** True when the cart was opened to go straight to checkout. */
  isCheckoutRequested: boolean;
  itemCount: number;
}

const toCartProduct = (product: CartProduct): CartProduct => ({
  id: product.id,
  name: product.name,
  price: String(product.price),
  image_url: product.image_url ?? undefined,
  seller: product.seller
    ? {
        username: product.seller.username,
        avatar: product.seller.avatar,
        avatar_url: product.seller.avatar_url,
      }
    : undefined,
  stock_quantity: typeof product.stock_quantity === "number" ? product.stock_quantity : null,
});

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider = ({ children }: { children: React.ReactNode }) => {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutRequested, setIsCheckoutRequested] = useState(false);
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
      return parsed.map(({ product, quantity }) => ({
        product: {
          id: product.id,
          name: product.name,
          price: String(product.price),
          image_url: product.image_url ?? undefined,
          seller: product.seller,
          stock_quantity:
            typeof product.stock_quantity === "number" ? product.stock_quantity : null,
        },
        quantity,
      }));
    } catch (error) {
      console.error("Could not restore the saved cart:", error);
      return [];
    }
  }, [isReady, snapshot]);

  const addToCart = (product: CartProduct, quantity: number = 1) => {
    if (!isReady) {
      throw new Error("Cart is still loading. Please try again.");
    }
    const existing = items.find((item) => item.product.id === product.id);
    const stock = typeof product.stock_quantity === "number" ? product.stock_quantity : null;
    const wanted = (existing?.quantity ?? 0) + quantity;
    if (stock !== null && wanted > stock) {
      throw new Error(
        stock === 0
          ? `${product.name} is out of stock.`
          : `Only ${stock} of ${product.name} left${existing ? `, and you already have ${existing.quantity} in your cart` : ""}.`,
      );
    }
    const cartProduct = toCartProduct(product);
    const nextItems = existing
      ? items.map((item) =>
          item.product.id === product.id
            ? { product: cartProduct, quantity: item.quantity + quantity }
            : item
        )
      : [...items, { product: cartProduct, quantity }];
    saveCart(nextItems);
  };

  const buyNow = (product: CartProduct, quantity: number = 1) => {
    if (!isReady) {
      throw new Error("Cart is still loading. Please try again.");
    }
    const stock = typeof product.stock_quantity === "number" ? product.stock_quantity : null;
    if (stock !== null && quantity > stock) {
      throw new Error(
        stock === 0 ? `${product.name} is out of stock.` : `Only ${stock} of ${product.name} left.`,
      );
    }
    const others = items.filter((item) => item.product.id !== product.id);
    writeSavedItems(combineItems(readSavedItems(), others));
    saveCart([{ product: toCartProduct(product), quantity }]);
    setIsCheckoutRequested(true);
    setIsCartOpen(true);
  };

  const removeFromCart = (productId: number) => {
    saveCart(items.filter((item) => item.product.id !== productId));
  };

  const updateQuantity = (productId: number, quantity: number) => {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error("Cart item quantity must be a positive integer.");
    }
    const current = items.find((item) => item.product.id === productId);
    if (!current) return;
    const stock = current.product.stock_quantity;
    if (typeof stock === "number" && quantity > stock) {
      throw new Error(`Only ${stock} of ${current.product.name} left.`);
    }
    saveCart(
      items.map((item) =>
        item.product.id === productId ? { ...item, quantity } : item,
      ),
    );
  };

  const clearCart = () => {
    saveCart([]);
  };

  const itemCount = items.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        isReady,
        isCartOpen,
        addToCart,
        buyNow,
        updateQuantity,
        replaceItems: saveCart,
        removeFromCart,
        clearCart,
        openCart: (options) => {
          setIsCheckoutRequested(options?.checkout === true);
          setIsCartOpen(true);
        },
        closeCart: () => {
          setIsCheckoutRequested(false);
          setIsCartOpen(false);
        },
        isCheckoutRequested,
        itemCount,
      }}
    >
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
