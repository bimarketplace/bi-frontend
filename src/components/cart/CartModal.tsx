"use client";

import React, { useState, useEffect } from "react";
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
  mergeGuestCart,
} from "@/lib/escrow";

const CHECKOUT_IDEMPOTENCY_KEY = "biMarketplace.escrowCheckoutIdempotencyKey";

const parseNairaPrice = (price: string) => Number(price.replace(/,/g, ""));

const formatNaira = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);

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
  } = useCart();
  const [isOpening, setIsOpening] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [step, setStep] = useState<"cart" | "delivery">("cart");
  const [delivery, setDelivery] = useState({
    full_name: "",
    address: "",
    phone: "",
    notes: "",
  });

  useEffect(() => {
    const timer = setTimeout(() => setIsOpening(true), 10);
    return () => clearTimeout(timer);
  }, []);

  const handleClose = () => {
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
        const serverCart = await mergeGuestCart(session.access_token, accountKey, items);
        if (!cartMatchesServer(items, serverCart.items)) {
          replaceItems(mapServerCartItems(serverCart.items, items));
          toast.error(
            "Your cart was updated with current items and prices. Review it before continuing.",
            { id: toastId, duration: 6000 },
          );
        } else {
          replaceItems(mapServerCartItems(serverCart.items, items));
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
      const serverCart = await mergeGuestCart(session.access_token, accountKey, items);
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
      clearCart();
      toast.success("Order paid from your wallet.", { id: toastId });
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
            {step === "cart" ? `Cart (${itemCount})` : "Delivery details"}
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
                          aria-label={`Increase ${item.product.name} quantity`}
                          className="flex h-6 w-5 items-center justify-center text-[18px] font-light leading-none text-[#b8b8b8]"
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
            <div className="flex flex-col gap-5">
              <button
                type="button"
                onClick={() => setStep("cart")}
                className="self-start text-sm font-semibold text-[#008000]"
              >
                Back to cart
              </button>
              <h4 className="text-lg font-bold text-zinc-900">Delivery details</h4>
              <label className="space-y-1 text-sm font-semibold text-zinc-700">
                Full name
                <input
                  autoComplete="name"
                  value={delivery.full_name}
                  onChange={(event) => setDelivery({ ...delivery, full_name: event.target.value })}
                  className="w-full rounded-xl border border-zinc-200 px-4 py-3 font-normal"
                />
              </label>
              <label className="space-y-1 text-sm font-semibold text-zinc-700">
                Delivery address
                <textarea
                  autoComplete="street-address"
                  value={delivery.address}
                  onChange={(event) => setDelivery({ ...delivery, address: event.target.value })}
                  className="w-full rounded-xl border border-zinc-200 px-4 py-3 font-normal"
                  rows={3}
                />
              </label>
              <label className="space-y-1 text-sm font-semibold text-zinc-700">
                Phone number
                <input
                  type="tel"
                  autoComplete="tel"
                  value={delivery.phone}
                  onChange={(event) => setDelivery({ ...delivery, phone: event.target.value })}
                  className="w-full rounded-xl border border-zinc-200 px-4 py-3 font-normal"
                />
              </label>
              <label className="space-y-1 text-sm font-semibold text-zinc-700">
                Delivery notes (optional)
                <textarea
                  value={delivery.notes}
                  onChange={(event) => setDelivery({ ...delivery, notes: event.target.value })}
                  className="w-full rounded-xl border border-zinc-200 px-4 py-3 font-normal"
                  rows={2}
                />
              </label>
              <p className="text-sm text-zinc-600">
                Purchases are paid from your wallet balance.{" "}
                <Link href="/wallet" onClick={handleClose} className="font-semibold text-[#008000] underline">
                  Add funds
                </Link>{" "}
                before continuing if needed.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="mt-auto shrink-0 border-t border-[#dedede] bg-white px-5 pb-5 pt-5 sm:p-6">
            <div className="mb-7 flex items-center justify-between">
              <span className="text-[18px] font-semibold text-[#111]">Total:</span>
              <span className="text-[20px] font-bold text-[#111]">{formatNaira(totalPrice)}</span>
            </div>
            <button 
              onClick={handleCheckout}
              disabled={isSubmitting || !isReady || sessionStatus === "loading"}
              className="flex h-[52px] w-full items-center justify-center rounded-full border border-black bg-[#008000] px-4 text-[14px] font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5 disabled:opacity-50"
            >
              {isSubmitting
                ? "Processing..."
                : step === "cart"
                  ? `Checkout (${itemCount} Items)`
                  : "Pay from wallet"}
            </button>
            <p className="mt-7 text-center text-[14px] text-[#c5c5c5]">
              {step === "cart"
                ? "Delivery fees will be paid on delivery."
                : "Purchases are paid from your wallet. Delivery fees will be paid on delivery."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default CartModal;
