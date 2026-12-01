"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  createWalletTopUp,
  getWallet,
  getWalletTopUp,
  Wallet as WalletData,
} from "@/lib/escrow";

const TOP_UP_KEY = "biMarketplace.walletTopUpIdempotencyKey";

const formatNaira = (kobo: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(kobo / 100);

const parseNairaToKobo = (value: string) => {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  const amount = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
};

export default function WalletPage() {
  const { data: session, status: sessionStatus } = useSession();
  const accessToken = session?.access_token;
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [amount, setAmount] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refreshWallet = async () => {
    if (!accessToken) return;
    setWallet(await getWallet(accessToken));
  };

  useEffect(() => {
    if (sessionStatus === "loading" || !accessToken) return;

    let active = true;
    const loadWallet = async () => {
      setIsLoading(true);
      setError("");
      try {
        const topupId = new URLSearchParams(window.location.search).get("topup");
        if (topupId) {
          for (let attempt = 0; attempt < 30; attempt += 1) {
            const topup = await getWalletTopUp(accessToken, topupId);
            if (!active) return;
            if (topup.status === "paid") {
              setNotice("Top-up confirmed and added to your wallet.");
              break;
            }
            if (topup.status === "failed") {
              setError("The top-up could not be confirmed. Contact support if funds were charged.");
              break;
            }
            if (attempt < 29) {
              await new Promise((resolve) => setTimeout(resolve, 2000));
            }
          }
        }
        const data = await getWallet(accessToken);
        if (active) setWallet(data);
      } catch (loadError) {
        if (active) {
          console.error("Failed to load wallet:", loadError);
          setError(loadError instanceof Error ? loadError.message : "Could not load your wallet.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void loadWallet();
    return () => {
      active = false;
    };
  }, [accessToken, sessionStatus]);

  const submitTopUp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accessToken || isSubmitting) return;
    const amountKobo = parseNairaToKobo(amount);
    if (amountKobo === null) {
      setError("Enter a valid amount greater than zero, with no more than two decimal places.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setNotice("");
    try {
      const saved = localStorage.getItem(TOP_UP_KEY);
      let idempotencyKey: string | null = null;
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (
          typeof parsed === "object" &&
          parsed !== null &&
          "amountKobo" in parsed &&
          parsed.amountKobo === amountKobo &&
          "key" in parsed &&
          typeof parsed.key === "string"
        ) {
          idempotencyKey = parsed.key;
        }
      }
      if (!idempotencyKey) {
        idempotencyKey = crypto.randomUUID();
        localStorage.setItem(TOP_UP_KEY, JSON.stringify({ amountKobo, key: idempotencyKey }));
      }

      let topup = await createWalletTopUp(accessToken, idempotencyKey, amountKobo);
      for (let attempt = 0; !topup.authorization_url && topup.status !== "paid" && attempt < 10; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        topup = await getWalletTopUp(accessToken, topup.id);
      }
      if (topup.status === "paid") {
        localStorage.removeItem(TOP_UP_KEY);
        await refreshWallet();
        setNotice("Top-up already confirmed and added to your wallet.");
      } else if (topup.authorization_url) {
        localStorage.removeItem(TOP_UP_KEY);
        window.location.assign(topup.authorization_url);
      } else {
        throw new Error("Payment setup is still processing. Please retry shortly.");
      }
    } catch (submitError) {
      console.error("Failed to start wallet top-up:", submitError);
      setError(submitError instanceof Error ? submitError.message : "Could not start the wallet top-up.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (sessionStatus !== "loading" && !accessToken) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-3xl flex-col items-center justify-center px-5 text-center">
        <h1 className="text-2xl font-bold text-zinc-950">Sign in to view your wallet</h1>
        <Link href="/auth/login?callbackUrl=%2Fwallet" className="mt-5 rounded-full bg-[#008000] px-6 py-3 font-semibold text-white">
          Sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 pb-24 pt-24 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-zinc-950">My wallet</h1>
          <p className="mt-2 text-sm text-zinc-600">Add funds for purchases. Payments are credited only after provider verification.</p>
        </div>
        <Link href="/orders" className="text-sm font-semibold text-[#008000] underline">
          View orders
        </Link>
      </div>

      <section className="mt-7 rounded-2xl bg-[#008000] p-6 text-white shadow-sm">
        <p className="text-sm font-medium text-white/80">Available balance</p>
        <p className="mt-2 text-3xl font-bold">
          {isLoading ? "Loading..." : formatNaira(wallet?.available_kobo ?? 0)}
        </p>
      </section>

      <section className="mt-6 rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold text-zinc-950">Add funds</h2>
        <form onSubmit={submitTopUp} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="wallet-topup-amount">Amount in naira</label>
          <input
            id="wallet-topup-amount"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="Amount in naira"
            className="min-w-0 flex-1 rounded-xl border border-zinc-200 px-4 py-3"
          />
          <button
            type="submit"
            disabled={isSubmitting || isLoading}
            className="rounded-full bg-[#008000] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {isSubmitting ? "Preparing payment..." : "Continue to Paystack"}
          </button>
        </form>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-3 text-sm text-emerald-700">{notice}</p>}
      </section>

      <section className="mt-6 rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold text-zinc-950">Recent top-ups</h2>
        {isLoading ? (
          <p className="mt-4 text-sm text-zinc-500">Loading wallet activity...</p>
        ) : !wallet?.topups.length ? (
          <p className="mt-4 text-sm text-zinc-500">No top-ups yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100">
            {wallet.topups.map((topup) => (
              <li key={topup.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <span className="font-medium text-zinc-800">{formatNaira(topup.amount_kobo)}</span>
                <span className="capitalize text-zinc-500">{topup.status.replace(/_/g, " ")}</span>
                <time className="text-xs text-zinc-400" dateTime={topup.created_at}>
                  {new Date(topup.created_at).toLocaleDateString()}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
