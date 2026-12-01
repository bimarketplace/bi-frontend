"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { Cancel01Icon, ShoppingBasket01Icon, Delete01Icon } from "hugeicons-react";
import { useCart } from "@/context/CartContext";
import toast from "react-hot-toast";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  clearGuestCartMerge,
  createEscrowCheckout,
  EscrowCheckout,
  getEscrowCheckout,
  mergeGuestCart,
} from "@/lib/escrow";

const PENDING_CHECKOUT_KEY = "biMarketplace.pendingEscrowCheckout";
const CHECKOUT_IDEMPOTENCY_KEY = "biMarketplace.escrowCheckoutIdempotencyKey";

const CartModal = ({ onClose }: { onClose: () => void }) => {
  const { data: session, status: sessionStatus } = useSession();
  const router = useRouter();
  const { items, isReady, removeFromCart, clearCart, itemCount } = useCart();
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
    (acc, item) => acc + parseFloat(item.product.price || "0") * item.quantity,
    0
  );

  const handleCheckout = async () => {
    if (!isReady || items.length === 0 || isSubmitting) return;
    if (sessionStatus === "loading") return;
    if (!session?.access_token) {
      router.push(`/auth/login?callbackUrl=${encodeURIComponent(window.location.href)}`);
      return;
    }
    if (step === "cart") {
      setStep("delivery");
      return;
    }
    if (!delivery.full_name.trim() || !delivery.address.trim() || !delivery.phone.trim()) {
      toast.error("Add your name, delivery address, and phone number to continue.");
      return;
    }

    const accountKey = session.user?.email;
    if (!accountKey) {
      toast.error("Your account needs an email address before checkout.");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Preparing secure checkout...");
    try {
      let checkout: EscrowCheckout | null = null;
      let checkoutId: string | null = null;
      const savedCheckout = localStorage.getItem(PENDING_CHECKOUT_KEY);
      if (savedCheckout) {
        const pending: unknown = JSON.parse(savedCheckout);
        if (
          typeof pending === "object" &&
          pending !== null &&
          "id" in pending &&
          typeof pending.id === "string" &&
          "accountKey" in pending &&
          pending.accountKey === accountKey &&
          "signature" in pending
        ) {
          const currentSignature = JSON.stringify({
            cartSignature: JSON.stringify(
              items
                .map(({ product, quantity }) => ({
                  product_id: product.id,
                  quantity,
                }))
                .sort((left, right) => left.product_id - right.product_id),
            ),
            delivery,
          });
          if (pending.signature === currentSignature) {
            checkoutId = pending.id;
          } else {
            localStorage.removeItem(PENDING_CHECKOUT_KEY);
            localStorage.removeItem(CHECKOUT_IDEMPOTENCY_KEY);
          }
        }
      }

      if (checkoutId) {
        checkout = await getEscrowCheckout(session.access_token, checkoutId);
      } else {
        await mergeGuestCart(session.access_token, accountKey, items);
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

      if (!checkout) {
        checkout = await createEscrowCheckout(
          session.access_token,
          idempotencyKey,
          delivery,
        );
        localStorage.setItem(
          PENDING_CHECKOUT_KEY,
          JSON.stringify({
            id: checkout.id,
            payment_reference: checkout.payment_reference,
            accountKey,
            signature: checkoutSignature,
          }),
        );
      }

      for (let attempt = 0; checkout && !checkout.authorization_url && attempt < 10; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        checkout = await getEscrowCheckout(session.access_token, checkout.id);
      }

      if (!checkout?.authorization_url) {
        throw new Error("Payment setup is still processing. Please try checkout again shortly.");
      }

      clearGuestCartMerge(accountKey);
      localStorage.removeItem(CHECKOUT_IDEMPOTENCY_KEY);
      clearCart();
      toast.success("Opening secure payment...", { id: toastId });
      window.location.assign(checkout.authorization_url);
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
        className={`absolute inset-0 bg-[#008000]/5 backdrop-blur-sm transition-opacity duration-300 ${isClosing ? 'opacity-0' : 'opacity-100'}`}
        onClick={handleClose}
      />
      
      {/* Drawer */}
      <div 
        className={`relative w-full sm:w-[400px] bg-white h-[90vh] sm:h-full shadow-2xl transition-transform duration-300 ease-out flex flex-col
          ${(!isOpening || isClosing) ? 'translate-y-full sm:translate-x-full' : 'translate-y-0 sm:translate-x-0'}`}
      >
        {/* Mobile Handle */}
        <div className="sm:hidden w-full flex justify-center py-3 shrink-0">
          <div className="w-12 h-1.5 bg-gray-300 rounded-full" />
        </div>

        {/* Header */}
        <div className="p-4 sm:p-6 flex items-center justify-between shrink-0">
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
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-500 gap-3">
              <ShoppingBasket01Icon size={48} className="opacity-20" />
              <p className="text-sm font-medium">Your cart is empty</p>
            </div>
          ) : step === "cart" ? (
            items.map((item) => (
              <div key={item.product.id} className="flex gap-4 p-3 bg-gray-50 rounded-xl border border-gray-100 group">
                <div className="relative w-16 h-16 rounded-lg overflow-hidden shrink-0">
                  <Image
                    src={item.product.image_url || "/assets/images/placeholder.png"}
                    alt={item.product.name}
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="flex-1 flex flex-col justify-center min-w-0">
                  <h4 className="text-sm font-bold text-gray-900 truncate">{item.product.name}</h4>
                  <p className="text-xs text-gray-500 font-medium">Qty: {item.quantity}</p>
                  <p className="text-sm font-bold text-[#008000]">
                    ₦{(parseFloat(item.product.price || "0") * item.quantity).toLocaleString()}
                  </p>
                </div>
                <button 
                  onClick={() => removeFromCart(item.product.id)}
                  className="p-2 text-red-500 hover:bg-red-50 rounded-full transition-colors self-center"
                >
                  <Delete01Icon size={18} />
                </button>
              </div>
            ))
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
            </div>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="p-4 sm:p-6 border-t border-[#f5f5f5] bg-white shrink-0 mt-auto">
            <div className="flex justify-between items-center mb-4 px-1">
              <span className="text-gray-500 text-xs font-bold tracking-wider uppercase">
                {step === "cart" ? "Estimated subtotal" : "Estimated total"}
              </span>
              <span className="text-2xl font-black text-gray-900">₦{totalPrice.toLocaleString()}</span>
            </div>
            <button 
              onClick={handleCheckout}
              disabled={isSubmitting || !isReady || sessionStatus === "loading"}
              className="w-full bg-[#008000] text-white py-5 rounded-[18px] font-black transition-all flex flex-col items-center justify-center gap-1 shadow-2xl shadow-[#008000]/20 hover:bg-[#006000] active:scale-[0.98] disabled:opacity-50"
            >
              <span className="uppercase tracking-widest text-[13px]">
                {isSubmitting ? 'Processing...' : step === "cart" ? 'Enter delivery details' : 'Continue to secure checkout'}
              </span>
              {!isSubmitting && (
                <span className="text-[10px] opacity-80 font-medium normal-case">
                  Sign in required. Product prices and payment totals are verified by the server.
                </span>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default CartModal;
