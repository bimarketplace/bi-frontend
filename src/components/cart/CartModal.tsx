"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import {
  ArrowLeft02Icon,
  Cancel01Icon,
  ShoppingBasket01Icon,
  Delete01Icon,
} from "hugeicons-react";
import toast from "react-hot-toast";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import type { CartItem } from "@/context/CartContext";
import type { EscrowCartItem } from "@/lib/escrow";
import {
  clearGuestCartMerge,
  createEscrowCheckout,
  createWalletTopUp,
  getWallet,
  getEscrowCart,
  getWalletTopUp,
  markGuestCartMerged,
  mergeGuestCart,
  replaceEscrowCart,
} from "@/lib/escrow";
import {
  clearBuyNow,
  combineItems,
  isBuyNowActive,
  readSavedItems,
  writeSavedItems,
} from "@/lib/buyNow";
import {
  DELIVERY_DRAFT_KEY,
  RESUME_CHECKOUT_KEY,
  TOP_UP_FAILED_MESSAGE,
  TOP_UP_PENDING_MESSAGE,
} from "@/lib/checkoutResume";

const CHECKOUT_IDEMPOTENCY_KEY = "biMarketplace.escrowCheckoutIdempotencyKey";

type DeliveryDetails = { full_name: string; address: string; phone: string; notes: string };

const EMPTY_DELIVERY: DeliveryDetails = { full_name: "", address: "", phone: "", notes: "" };

const loadDeliveryDraft = (): DeliveryDetails => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(DELIVERY_DRAFT_KEY) ?? "null");
    if (typeof saved !== "object" || saved === null) return EMPTY_DELIVERY;
    const read = (key: keyof DeliveryDetails) =>
      key in saved && typeof (saved as Record<string, unknown>)[key] === "string"
        ? ((saved as Record<string, string>)[key])
        : "";
    return {
      full_name: read("full_name"),
      address: read("address"),
      phone: read("phone"),
      notes: read("notes"),
    };
  } catch {
    return EMPTY_DELIVERY;
  }
};

const hasDeliveryDetails = (delivery: DeliveryDetails) =>
  Boolean(delivery.full_name.trim() && delivery.address.trim() && delivery.phone.trim());

const parseNairaPrice = (price: string) => Number(price.replace(/,/g, ""));

const formatNaira = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);

const groupItemsBySeller = (items: CartItem[]) => {
  const groups = new Map<string, CartItem[]>();
  for (const item of items) {
    const sellerName = item.product.seller?.username || "Marketplace seller";
    const group = groups.get(sellerName) || [];
    group.push(item);
    groups.set(sellerName, group);
  }
  return Array.from(groups, ([sellerName, sellerItems]) => ({
    sellerName,
    items: sellerItems,
  }));
};

const cartMatchesServer = (items: CartItem[], serverItems: EscrowCartItem[]) =>
  items.length === serverItems.length &&
  serverItems.every((serverItem) => {
    const item = items.find(({ product }) => product.id === serverItem.product_id);
    return (
      item !== undefined &&
      item.quantity === serverItem.quantity &&
      item.product.name === serverItem.title &&
      Math.round(Number(item.product.price) * 100) === serverItem.unit_price_kobo
    );
  });

const mapServerCartItems = (
  serverItems: EscrowCartItem[],
  currentItems: CartItem[],
): CartItem[] =>
  serverItems.map((serverItem) => {
    const existing = currentItems.find(
      ({ product }) => product.id === serverItem.product_id,
    );
    return {
      product: {
        id: serverItem.product_id,
        name: serverItem.title,
        price: serverItem.unit_price,
        image_url: existing?.product.image_url,
        seller: {
          username: serverItem.seller_username,
          avatar_url: serverItem.seller_avatar_url,
          avatar: existing?.product.seller?.avatar,
        },
      },
      quantity: serverItem.quantity,
    };
  });

const CartModal = ({ onClose }: { onClose: () => void }) => {
  const { data: session, status: sessionStatus } = useSession();
  const router = useRouter();
  const {
    items,
    isReady,
    replaceItems,
    removeFromCart,
    updateQuantity,
    clearCart,
    itemCount,
    isCheckoutRequested,
  } = useCart();
  const [isOpening, setIsOpening] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [step, setStep] = useState<"cart" | "delivery">("cart");
  const [walletBalanceKobo, setWalletBalanceKobo] = useState<number | null>(null);
  const [delivery, setDelivery] = useState<DeliveryDetails>(loadDeliveryDraft);
  const [isAddressEditing, setIsAddressEditing] = useState(() => !hasDeliveryDetails(delivery));
  const [isNotesEditing, setIsNotesEditing] = useState(() => Boolean(delivery.notes));
  const [showPaymentInfo, setShowPaymentInfo] = useState(false);
  const autoCheckoutStarted = useRef(false);
  // Opened normally, any set-aside items are put back (below), so there is nothing to mention.
  const [savedForLaterCount, setSavedForLaterCount] = useState(() =>
    isCheckoutRequested ? readSavedItems().reduce((total, item) => total + item.quantity, 0) : 0,
  );

  // Puts the items set aside by "Buy Now" back into the cart.
  const restoreSavedItems = (baseItems: CartItem[]) => {
    if (!isBuyNowActive()) return;
    const restored = combineItems(baseItems, readSavedItems());
    clearBuyNow();
    replaceItems(restored);
    const accountKey = session?.user?.email;
    if (accountKey && localStorage.getItem(`biMarketplace.escrowCartMerge.${accountKey}`)) {
      markGuestCartMerged(
        accountKey,
        restored.map(({ product, quantity }) => ({ product_id: product.id, quantity })),
      );
    }
  };

  // Opened normally after an unfinished "Buy Now": bring the other items back.
  useEffect(() => {
    if (isReady && !isCheckoutRequested && isBuyNowActive()) restoreSavedItems(items);
    // Runs once the cart has loaded; restoreSavedItems reads the latest state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady]);

  /**
   * Makes the server cart match this checkout. For "Buy Now" it holds only the
   * chosen product, and anything else already on the server is set aside.
   */
  const syncServerCart = async (token: string, accountKey: string) => {
    if (!isBuyNowActive()) return mergeGuestCart(token, accountKey, items);
    const serverCart = await getEscrowCart(token);
    const buying = new Set(items.map(({ product }) => product.id));
    const leftOnServer = mapServerCartItems(
      serverCart.items.filter((item) => !buying.has(item.product_id)),
      [],
    );
    if (leftOnServer.length > 0) {
      const saved = combineItems(readSavedItems(), leftOnServer);
      writeSavedItems(saved);
      setSavedForLaterCount(saved.reduce((total, item) => total + item.quantity, 0));
    }
    const target = items.map(({ product, quantity }) => ({ product_id: product.id, quantity }));
    markGuestCartMerged(accountKey, target);
    return replaceEscrowCart(token, target);
  };

  useEffect(() => {
    localStorage.setItem(DELIVERY_DRAFT_KEY, JSON.stringify(delivery));
  }, [delivery]);

  useEffect(() => {
    const timer = setTimeout(() => setIsOpening(true), 10);
    return () => clearTimeout(timer);
  }, []);

  const handleClose = () => {
    restoreSavedItems(items);
    setIsClosing(true);
    setIsOpening(false);
    setTimeout(onClose, 300);
  };

  const totalPrice = items.reduce(
    (acc, item) => acc + parseNairaPrice(item.product.price || "0") * item.quantity,
    0
  );

  const handleCheckout = async () => {
    if (!isReady || items.length === 0 || isSubmitting) return;
    if (sessionStatus === "loading") return;
    if (!session?.access_token) {
      router.push(`/auth/login?callbackUrl=${encodeURIComponent(window.location.href)}`);
      return;
    }
    const accountKey = session.user?.email;
    if (!accountKey) {
      toast.error("Your account needs an email address before checkout.");
      return;
    }

    if (step === "cart") {
      setIsSubmitting(true);
      const toastId = toast.loading("Checking your cart and current prices...");
      try {
        const serverCart = await syncServerCart(session.access_token, accountKey);
        if (!cartMatchesServer(items, serverCart.items)) {
          replaceItems(mapServerCartItems(serverCart.items, items));
          toast.error(
            "Your cart was updated with current items and prices. Review it before continuing.",
            { id: toastId, duration: 6000 },
          );
        } else {
          replaceItems(mapServerCartItems(serverCart.items, items));
          const wallet = await getWallet(session.access_token);
          setWalletBalanceKobo(wallet.available_kobo);
          setIsAddressEditing(!hasDeliveryDetails(delivery));
          toast.dismiss(toastId);
          setStep("delivery");
        }
      } catch (error) {
        console.error("Failed to sync cart prices:", error);
        toast.error(
          error instanceof Error ? error.message : "Unable to refresh your cart.",
          { id: toastId, duration: 6000 },
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    if (!delivery.full_name.trim() || !delivery.address.trim() || !delivery.phone.trim()) {
      toast.error("Add your name, delivery address, and phone number to continue.");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Checking your wallet and placing the order...");
    try {
      const serverCart = await syncServerCart(session.access_token, accountKey);
      if (!cartMatchesServer(items, serverCart.items)) {
        replaceItems(mapServerCartItems(serverCart.items, items));
        setStep("cart");
        toast.error(
          "Your cart or prices changed. Review the updated cart before paying.",
          { id: toastId, duration: 6000 },
        );
        setIsSubmitting(false);
        return;
      }

      const cartSignature = JSON.stringify(
        items
          .map(({ product, quantity }) => ({
            product_id: product.id,
            quantity,
          }))
          .sort((left, right) => left.product_id - right.product_id),
      );
      const checkoutSignature = JSON.stringify({ cartSignature, delivery });
      const savedIdempotency = localStorage.getItem(CHECKOUT_IDEMPOTENCY_KEY);
      let idempotencyKey: string | null = null;
      if (savedIdempotency) {
        const parsed: unknown = JSON.parse(savedIdempotency);
        if (
          typeof parsed === "object" &&
          parsed !== null &&
          "signature" in parsed &&
          parsed.signature === checkoutSignature &&
          "key" in parsed &&
          typeof parsed.key === "string"
        ) {
          idempotencyKey = parsed.key;
        }
      }
      if (!idempotencyKey) {
        idempotencyKey = crypto.randomUUID();
        localStorage.setItem(
          CHECKOUT_IDEMPOTENCY_KEY,
          JSON.stringify({ signature: checkoutSignature, key: idempotencyKey }),
        );
      }

      await createEscrowCheckout(session.access_token, idempotencyKey, delivery);

      clearGuestCartMerge(accountKey);
      localStorage.removeItem(CHECKOUT_IDEMPOTENCY_KEY);
      localStorage.removeItem(RESUME_CHECKOUT_KEY);
      const savedItems = isBuyNowActive() ? readSavedItems() : [];
      clearBuyNow();
      setSavedForLaterCount(0);
      if (savedItems.length > 0) replaceItems(savedItems);
      else clearCart();
      toast.success(
        savedItems.length > 0
          ? "Order paid from your wallet. Your other items are back in your cart."
          : "Order paid from your wallet.",
        { id: toastId },
      );
      handleClose();
      router.push("/orders");
    } catch (error) {
      console.error("Escrow checkout failed:", error);
      toast.error(
        error instanceof Error ? error.message : "Unable to start checkout. Please try again.",
        { id: toastId, duration: 6000 },
      );
      setIsSubmitting(false);
    }
  };

  const totalKobo = Math.round(totalPrice * 100);
  const shortfallKobo =
    walletBalanceKobo === null ? 0 : Math.max(0, totalKobo - walletBalanceKobo);
  const needsTopUp = step === "delivery" && shortfallKobo > 0;

  // Opened from "Buy Now" or after a wallet top-up: go straight to delivery and payment.
  useEffect(() => {
    if (
      !isCheckoutRequested ||
      autoCheckoutStarted.current ||
      !isReady ||
      sessionStatus === "loading" ||
      items.length === 0 ||
      step !== "cart"
    ) {
      return;
    }
    autoCheckoutStarted.current = true;
    void handleCheckout();
    // handleCheckout reads the latest cart and session; it only needs to run once here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCheckoutRequested, isReady, sessionStatus, items.length, step]);

  const handleTopUpShortfall = async () => {
    if (!session?.access_token || isSubmitting || shortfallKobo <= 0) return;
    if (!hasDeliveryDetails(delivery)) {
      toast.error("Add your name, delivery address, and phone number first.");
      setIsAddressEditing(true);
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Preparing your top-up...");
    try {
      let topup = await createWalletTopUp(
        session.access_token,
        crypto.randomUUID(),
        shortfallKobo,
      );
      for (let attempt = 0; !topup.authorization_url && topup.status !== "paid" && topup.status !== "failed" && attempt < 10; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        topup = await getWalletTopUp(session.access_token, topup.id);
      }
      if (topup.status === "paid") {
        const wallet = await getWallet(session.access_token);
        setWalletBalanceKobo(wallet.available_kobo);
        toast.success("Top-up confirmed. You can pay now.", { id: toastId });
        setIsSubmitting(false);
        return;
      }
      if (!topup.authorization_url) {
        throw new Error(topup.status === "failed" ? TOP_UP_FAILED_MESSAGE : TOP_UP_PENDING_MESSAGE);
      }
      localStorage.setItem(RESUME_CHECKOUT_KEY, "1");
      toast.loading("Opening Paystack...", { id: toastId });
      window.location.assign(topup.authorization_url);
    } catch (error) {
      console.error("Checkout top-up failed:", error);
      toast.error(
        error instanceof Error ? error.message : "Could not start the top-up.",
        { id: toastId, duration: 6000 },
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end sm:items-stretch sm:justify-end overflow-hidden">
      {/* Backdrop */}
      <div 
        className={`absolute inset-0 hidden bg-black/30 backdrop-blur-sm transition-opacity duration-300 sm:block ${isClosing ? 'opacity-0' : 'opacity-100'}`}
        onClick={handleClose}
      />
      
      {/* Drawer */}
      <div 
        className={`relative flex h-[100dvh] w-full flex-col bg-white pt-[env(safe-area-inset-top)] shadow-2xl transition-transform duration-300 ease-out sm:h-full sm:w-[400px] sm:pt-0
          ${(!isOpening || isClosing) ? 'translate-y-full sm:translate-x-full' : 'translate-y-0 sm:translate-x-0'}`}
      >
        <div className="flex h-[60px] shrink-0 items-center gap-3 border-b border-[#e5e5e5] px-5 sm:hidden">
          <button
            type="button"
            onClick={() => step === "cart" ? handleClose() : setStep("cart")}
            aria-label={step === "cart" ? "Close cart" : "Back to cart"}
            className="text-black"
          >
            <ArrowLeft02Icon size={18} strokeWidth={1.8} />
          </button>
          <h3 className="text-[20px] font-semibold text-black">
            {step === "cart" ? `Cart (${itemCount})` : "Checkout"}
          </h3>
        </div>

        <div className="hidden shrink-0 items-center justify-between p-4 sm:flex sm:p-6">
          <div className="flex items-center gap-3">
            <ShoppingBasket01Icon className="text-[#008000]" size={24} />
            <h3 className="text-xl font-bold text-gray-900">Your Cart ({itemCount})</h3>
          </div>
          <button 
            onClick={handleClose}
            className="p-2 hover:bg-gray-100 bg-gray-50 rounded-full text-gray-900 transition-colors"
          >
            <Cancel01Icon size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-0 sm:p-4">
          {savedForLaterCount > 0 && items.length > 0 && (
            <p className="mx-5 mt-4 rounded-2xl border border-[#e5e5e5] bg-[#f6fbf6] px-4 py-3 text-[13px] leading-5 text-[#444] sm:mx-0 sm:mt-0">
              You&apos;re buying only this item. {savedForLaterCount === 1 ? "1 other item" : `${savedForLaterCount} other items`} in your cart{" "}
              {savedForLaterCount === 1 ? "is" : "are"} saved for later.
            </p>
          )}
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-500 gap-3">
              <ShoppingBasket01Icon size={48} className="opacity-20" />
              <p className="text-sm font-medium">Your cart is empty</p>
            </div>
          ) : step === "cart" ? (
            items.map((item) => {
              const seller = item.product.seller;
              const sellerAvatar = seller?.avatar_url || seller?.avatar;
              return (
                <div
                  key={item.product.id}
                  className="flex gap-[14px] border-b border-[#e5e5e5] px-5 py-5 sm:gap-4 sm:rounded-xl sm:border sm:border-gray-100 sm:bg-gray-50 sm:p-3"
                >
                  <div className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-md bg-[#f5f5f5] sm:h-16 sm:w-16">
                    <Image
                      src={item.product.image_url || "/assets/images/placeholder.png"}
                      alt={item.product.name}
                      fill
                      className="object-cover"
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <h4 className="truncate text-[14px] font-semibold leading-5 text-[#111]">
                        {item.product.name}
                      </h4>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.product.id)}
                        aria-label={`Remove ${item.product.name} from cart`}
                        className="-mr-1 -mt-1 shrink-0 rounded-full p-1 text-red-500 transition-colors hover:bg-red-50"
                      >
                        <Delete01Icon size={18} />
                      </button>
                    </div>
                    <div className="flex min-w-0 items-center gap-1.5">
                      {sellerAvatar ? (
                        <Image
                          src={sellerAvatar}
                          alt=""
                          width={20}
                          height={20}
                          className="h-5 w-5 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e7e7e7] text-[9px] font-semibold text-[#666]">
                          {seller?.username?.charAt(0).toUpperCase() || "S"}
                        </span>
                      )}
                      <span className="truncate text-[11px] text-[#777]">
                        {seller?.username || "Seller"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[14px] text-[#888]">
                        {formatNaira(parseNairaPrice(item.product.price || "0"))}
                      </p>
                      <div className="flex h-[36px] w-[96px] shrink-0 items-center justify-between rounded-full border border-[#d6d6d6] px-2">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                          aria-label={`Decrease ${item.product.name} quantity`}
                          className="flex h-6 w-5 items-center justify-center text-[18px] font-light leading-none text-[#b8b8b8] disabled:cursor-not-allowed"
                        >
                          −
                        </button>
                        <span className="min-w-[16px] text-center text-[13px] text-[#111]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                          disabled={
                            typeof item.product.stock_quantity === "number" &&
                            item.quantity >= item.product.stock_quantity
                          }
                          aria-label={`Increase ${item.product.name} quantity`}
                          className="flex h-6 w-5 items-center justify-center text-[18px] font-light leading-none text-[#b8b8b8] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="flex flex-col gap-5 px-5 pb-5 pt-5 sm:px-2">
              <button
                type="button"
                onClick={() => setStep("cart")}
                className="hidden self-start text-sm font-semibold text-[#008000] sm:block"
              >
                Back to cart
              </button>
              <section className="border-b border-[#ededed] pb-6">
                <h4 className="text-[18px] font-semibold text-[#111]">Delivery Address</h4>
                {isAddressEditing ? (
                  <div className="mt-4 flex flex-col gap-3">
                    <input
                      autoComplete="name"
                      aria-label="Full name"
                      placeholder="Full name"
                      value={delivery.full_name}
                      onChange={(event) => setDelivery({ ...delivery, full_name: event.target.value })}
                      className="w-full rounded-full border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-[13px] text-[14px] font-normal text-[#444] outline-none focus:border-[#008000]"
                    />
                    <textarea
                      autoComplete="street-address"
                      aria-label="Delivery address"
                      placeholder="Street address, city, state"
                      value={delivery.address}
                      onChange={(event) => setDelivery({ ...delivery, address: event.target.value })}
                      className="min-h-[104px] w-full resize-none overflow-y-auto whitespace-pre-wrap break-words rounded-[28px] border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-[14px] text-[14px] font-normal leading-6 text-[#444] outline-none [overflow-wrap:anywhere] focus:border-[#008000]"
                      rows={2}
                      wrap="soft"
                    />
                    <input
                      type="tel"
                      autoComplete="tel"
                      aria-label="Phone number"
                      placeholder="Phone number"
                      value={delivery.phone}
                      onChange={(event) => setDelivery({ ...delivery, phone: event.target.value })}
                      className="w-full rounded-full border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-[13px] text-[14px] font-normal text-[#444] outline-none focus:border-[#008000]"
                    />
                    {isNotesEditing && (
                      <textarea
                        aria-label="Delivery notes"
                        placeholder="Delivery notes (optional)"
                        value={delivery.notes}
                        onChange={(event) => setDelivery({ ...delivery, notes: event.target.value })}
                        className="w-full rounded-xl border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-3 text-[14px] font-normal text-[#444] outline-none focus:border-[#008000]"
                        rows={2}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setIsNotesEditing((editing) => !editing)}
                      className="self-start text-[14px] font-medium text-[#008000]"
                    >
                      {isNotesEditing ? "Hide delivery notes" : "Add delivery notes (optional)"}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="mt-4 rounded-full border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-[13px] text-[14px] text-[#444]">
                      {delivery.address}
                    </div>
                    <p className="mt-2 px-1 text-[12px] text-[#777]">
                      {delivery.full_name} · {delivery.phone}
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsAddressEditing(true)}
                      className="mt-3 text-[14px] font-medium text-[#008000]"
                    >
                      Change Delivery Address
                    </button>
                  </>
                )}
                {isAddressEditing && delivery.full_name.trim() && delivery.address.trim() && delivery.phone.trim() && (
                  <button
                    type="button"
                    onClick={() => setIsAddressEditing(false)}
                    className="mt-3 text-[14px] font-medium text-[#008000]"
                  >
                    Save Delivery Address
                  </button>
                )}
              </section>

              <section className="border-b border-[#ededed] pb-6">
                <h4 className="text-[18px] font-semibold text-[#111]">Payment Method</h4>
                <div className="mt-4 flex min-h-[70px] items-center gap-4 rounded-full border border-[#e2e2e2] bg-[#fafafa] px-4 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e7f7e7] text-[#008000]">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none">
                      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h11A2.5 2.5 0 0 1 20 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 15.5v-7Z" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M4 10h16" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium text-[#444]">BI Marketplace Wallet</span>
                    <span className="mt-1 block text-[13px] text-[#777]">
                      Balance: {walletBalanceKobo === null ? "Loading..." : formatNaira(walletBalanceKobo / 100)}
                    </span>
                  </span>
                </div>
                {needsTopUp && (
                  <p className="mt-2 text-[12px] text-[#9a5600]">
                    You need {formatNaira(shortfallKobo / 100)} more to pay for this order. Top up below and
                    you will come straight back here.{" "}
                    <Link href="/wallet" onClick={handleClose} className="font-semibold text-[#008000] underline">
                      Open wallet
                    </Link>
                  </p>
                )}
              </section>

              <section className="pb-2">
                <h4 className="text-[18px] font-semibold text-[#111]">Delivery Package &amp; Estimates</h4>
                <div className="mt-5 flex flex-col gap-6">
                  {groupItemsBySeller(items).map((group) => (
                    <div key={group.sellerName}>
                      <p className="mb-4 text-[14px] text-[#444]">Vendor: {group.sellerName}</p>
                      <div className="flex flex-col gap-4">
                        {group.items.map((item) => (
                          <div key={item.product.id} className="flex gap-[13px]">
                            <div className="relative h-[70px] w-[84px] shrink-0 overflow-hidden rounded-md bg-[#f5f5f5]">
                              <Image
                                src={item.product.image_url || "/assets/images/placeholder.png"}
                                alt={item.product.name}
                                fill
                                className="object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1 text-[14px] leading-5 text-[#222]">
                              <p className="font-medium">{item.product.name} (x{item.quantity})</p>
                              <p className="mt-1">Delivery: arranged with the vendor in chat</p>
                              <p className="mt-2 text-[#555]">Any delivery fee is agreed with the vendor and paid on delivery.</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="mt-auto shrink-0 border-t border-[#dedede] bg-white px-5 pb-5 pt-5 sm:p-6">
            <div className="relative mb-7 flex items-center justify-between border-y border-[#ededed] py-3">
              <span className="flex items-center gap-2 text-[18px] font-semibold text-[#111]">
                {step === "cart" ? "Total:" : "Total to Pay"}
                {step === "delivery" && (
                  <button
                    type="button"
                    onClick={() => setShowPaymentInfo((shown) => !shown)}
                    aria-label="About escrow and delivery fees"
                    aria-expanded={showPaymentInfo}
                    className="text-[#111]"
                  >
                    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-[15px] w-[15px]" fill="none">
                      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="1.5" />
                      <path d="M10 9v4m0-6h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
                )}
              </span>
              <span className="text-[20px] font-bold text-[#111]">{formatNaira(totalPrice)}</span>
              {showPaymentInfo && step === "delivery" && (
                <p role="status" className="absolute bottom-full left-0 z-10 mb-2 max-w-[250px] rounded-xl bg-black px-3 py-2 text-[11px] leading-4 text-white shadow-lg">
                  Your item payment is held safely in escrow until you confirm delivery. Delivery fees are paid separately to the rider.
                </p>
              )}
            </div>
            <button 
              onClick={needsTopUp ? handleTopUpShortfall : handleCheckout}
              disabled={isSubmitting || !isReady || sessionStatus === "loading" || (step === "delivery" && walletBalanceKobo === null)}
              className="flex h-[52px] w-full items-center justify-center rounded-full border border-black bg-[#008000] px-4 text-[14px] font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5 disabled:opacity-50"
            >
              {isSubmitting
                ? "Processing..."
                : step === "cart"
                  ? `Checkout (${itemCount} Items)`
                  : needsTopUp
                    ? `Top up ${formatNaira(shortfallKobo / 100)} and continue`
                    : `Pay ${formatNaira(totalPrice)}`}
            </button>
            {step === "cart" && (
              <p className="mt-7 text-center text-[14px] text-[#c5c5c5]">
                Any delivery fee is agreed with the vendor and paid on delivery.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default CartModal;
