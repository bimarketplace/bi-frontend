"use client";

import Link from "next/link";

type Role = "buyer" | "seller";

// What each order step means, told from the viewer's side.
const STEP_DETAILS: Record<string, { title: string; buyer: string; seller: string; problem?: boolean }> = {
  started: {
    title: "Awaiting confirmation",
    buyer: "Your order was created. We are confirming your payment before the seller is told to hand it over.",
    seller: "The buyer started an order. Wait until payment is confirmed before handing anything over.",
  },
  pending_payment: {
    title: "Awaiting payment",
    buyer: "Your order is waiting for payment. It is not placed until the payment goes through.",
    seller: "The buyer has not paid yet. Do not hand anything over until this changes to Order placed.",
  },
  paid: {
    title: "Order placed",
    buyer: "You paid. The money is held safely in BI Escrow and the seller has not been paid yet.",
    seller: "The buyer has paid and the money is held in BI Escrow. Hand over or ship the item, then mark it as sent on your Orders page.",
  },
  shipped: {
    title: "Order on the way",
    buyer: "The seller marked your order as handed over or shipped. Check the item, then confirm receipt on your Orders page. If something is wrong, report an issue before you confirm.",
    seller: "You marked this order as handed over. You are paid once the buyer confirms receipt, or automatically after the waiting time if they report no problem.",
  },
  delivered: {
    title: "Delivery arrived",
    buyer: "You confirmed you received the item. The payment goes to the seller unless you report an issue before the release time.",
    seller: "The buyer confirmed they received the item. Your payment will be released to your wallet shortly.",
  },
  released: {
    title: "Payment released",
    buyer: "The seller has been paid. This order is complete.",
    seller: "The payment is now in your BI wallet. You can withdraw it from your Wallet.",
  },
  disputed: {
    title: "Dispute raised",
    buyer: "You reported an issue. The payment is frozen in escrow while our team reviews this order and this chat. Keep all communication here.",
    seller: "The buyer reported an issue. The payment is frozen in escrow while our team reviews this order and this chat. Keep all communication here.",
    problem: true,
  },
  refund_pending: {
    title: "Refund in progress",
    buyer: "A refund to you is being processed.",
    seller: "This order is being refunded to the buyer.",
    problem: true,
  },
  refunded: {
    title: "Order refunded",
    buyer: "Your payment was refunded.",
    seller: "This order was refunded to the buyer.",
    problem: true,
  },
  refund_failed: {
    title: "Refund delayed",
    buyer: "The refund could not be completed yet. Our team is working on it.",
    seller: "The refund to the buyer could not be completed yet.",
    problem: true,
  },
  expired: {
    title: "Order expired",
    buyer: "The checkout expired before payment, so no money was taken.",
    seller: "The buyer did not pay in time, so this order was cancelled.",
    problem: true,
  },
};

export const hasStepDetails = (step: string) => step in STEP_DETAILS;

const formatStepTime = (createdAt: string) =>
  new Date(createdAt).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function OrderStepSheet({
  step,
  createdAt,
  role,
  onClose,
}: {
  step: string;
  createdAt: string;
  role: Role;
  onClose: () => void;
}) {
  const details = STEP_DETAILS[step];
  if (!details) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby="order-step-title">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/40 animate-in fade-in duration-200" />
      <div
        className="relative w-full max-w-[480px] rounded-t-[28px] bg-white px-5 pt-3 animate-in slide-in-from-bottom duration-300 sm:mb-6 sm:rounded-[28px]"
        style={{ paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[#e2e2e2] sm:hidden" />
        <div className="flex justify-center">
          <span
            className={`rounded-full px-3 py-1 text-[13px] ${
              details.problem ? "bg-[#fdeeee] text-[#f06a6a]" : "bg-[#eef7ee] text-[#4caf50]"
            }`}
          >
            {formatStepTime(createdAt)}
          </span>
        </div>
        <h2 id="order-step-title" className="mt-4 text-center text-[20px] font-semibold text-black">
          {details.title}
        </h2>
        <p className="mx-auto mt-2 max-w-[360px] text-center text-[14px] leading-relaxed text-[#555]">
          {details[role]}
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <Link
            href={role === "seller" ? "/orders?role=seller" : "/orders"}
            className="flex h-[52px] w-full items-center justify-center rounded-full border border-black bg-[#008000] text-[14px] font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
          >
            View order
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="h-[52px] w-full rounded-full border border-black bg-white text-[14px] font-semibold text-zinc-950 shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
