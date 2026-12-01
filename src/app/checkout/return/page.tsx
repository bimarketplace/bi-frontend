"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { EscrowCheckout, getEscrowCheckout } from "@/lib/escrow";

const PENDING_CHECKOUT_KEY = "biMarketplace.pendingEscrowCheckout";
const CHECKOUT_IDEMPOTENCY_KEY = "biMarketplace.escrowCheckoutIdempotencyKey";

interface PendingCheckout {
  id: string;
  payment_reference: string;
  accountKey: string;
}

const isPendingCheckout = (value: unknown): value is PendingCheckout =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string" &&
  "payment_reference" in value &&
  typeof value.payment_reference === "string" &&
  "accountKey" in value &&
  typeof value.accountKey === "string";

export default function CheckoutReturnPage() {
  const { data: session, status: sessionStatus } = useSession();
  const accountEmail = session?.user?.email;
  const [checkout, setCheckout] = useState<EscrowCheckout | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (sessionStatus === "loading") return;
    const accessToken = session?.access_token;
    if (!accessToken) return;

    let active = true;
    const loadStatus = async () => {
      try {
        const rawPending = localStorage.getItem(PENDING_CHECKOUT_KEY);
        const pending: unknown = rawPending ? JSON.parse(rawPending) : null;
        if (!isPendingCheckout(pending)) {
          throw new Error("We couldn't find the checkout to verify. Check your orders or contact support.");
        }
        if (pending.accountKey !== accountEmail) {
          throw new Error("Sign in with the account used to start this checkout.");
        }

        const searchParams = new URLSearchParams(window.location.search);
        const reference = searchParams.get("reference") || searchParams.get("trxref");
        if (reference && reference !== pending.payment_reference) {
          throw new Error("The returned payment reference doesn't match this checkout.");
        }

        for (let attempt = 0; attempt < 12; attempt += 1) {
          const current = await getEscrowCheckout(accessToken, pending.id);
          if (!active) return;
          setCheckout(current);

          if (current.status === "paid" || current.status === "expired" || current.status === "unmatched") {
            localStorage.removeItem(PENDING_CHECKOUT_KEY);
            localStorage.removeItem(CHECKOUT_IDEMPOTENCY_KEY);
            return;
          }

          if (attempt < 11) {
            await new Promise((resolve) => setTimeout(resolve, 2000));
          }
        }
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Unable to verify payment status.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void loadStatus();
    return () => {
      active = false;
    };
  }, [accountEmail, session?.access_token, sessionStatus]);

  const authenticationError =
    sessionStatus !== "loading" && !session?.access_token
      ? "Sign in to view your checkout status."
      : "";
  const displayedError = error || authenticationError;

  const statusMessage = checkout?.status === "paid"
    ? "Payment confirmed. Your order is being processed."
    : checkout?.status === "unmatched"
      ? "Payment received and under review. We’ll update your order when it’s resolved."
      : checkout?.status === "expired"
        ? "This checkout expired. You can start a new checkout from your cart."
        : "Payment is not confirmed yet. We’re checking the server for an update.";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAFAFA] px-4 py-12">
      <section className="w-full max-w-lg rounded-2xl border border-zinc-100 bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-zinc-950">Checkout status</h1>
        {sessionStatus === "loading" || (isLoading && !displayedError) ? (
          <p className="mt-4 text-zinc-600">Verifying payment status…</p>
        ) : displayedError ? (
          <p role="alert" className="mt-4 text-red-700">{displayedError}</p>
        ) : (
          <p className="mt-4 text-zinc-700">{statusMessage}</p>
        )}
        {checkout && (
          <p className="mt-3 text-sm text-zinc-500">
            Reference: {checkout.payment_reference}
          </p>
        )}
        <Link
          href="/"
          className="mt-8 inline-flex rounded-full bg-[#008000] px-6 py-3 font-semibold text-white hover:bg-[#006000]"
        >
          Return to marketplace
        </Link>
      </section>
    </main>
  );
}
