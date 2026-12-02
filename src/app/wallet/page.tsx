"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { ArrowLeft02Icon, Cancel01Icon } from "hugeicons-react";
import {
  createWalletTopUp,
  getWallet,
  getWalletTopUp,
  Wallet as WalletData,
} from "@/lib/escrow";
import { formatMoneyInput, sanitizeMoneyValue } from "@/lib/money";

const TOP_UP_KEY = "biMarketplace.walletTopUpIdempotencyKey";

const formatNaira = (kobo: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(kobo / 100);

const formatTransactionDate = (value: string) => {
  const date = new Date(value);
  const time = date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  const day = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${time}, ${day}`;
};

const formatTransactionAmount = (kobo: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(kobo / 100);

const parseNairaToKobo = (value: string) => {
  const trimmed = sanitizeMoneyValue(value);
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
  const [isBalanceVisible, setIsBalanceVisible] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAddMoneyOpen, setIsAddMoneyOpen] = useState(false);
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
        throw new Error("Payment setup is still pending. No funds have been added yet. Please try again shortly.");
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
    <>
    <section className="min-h-screen bg-white pb-8 pt-[env(safe-area-inset-top)] md:hidden">
      <header className="flex h-[60px] items-center gap-3 border-b border-[#e5e5e5] px-4">
        <Link href="/profile" aria-label="Back to profile" className="text-black">
          <ArrowLeft02Icon size={18} strokeWidth={1.8} />
        </Link>
        <h1 className="text-[20px] font-semibold text-black">My Wallet</h1>
      </header>

      <div className="mx-5 mt-4 flex h-[140px] flex-col items-center justify-center overflow-hidden rounded-[30px] bg-[#008000] text-white">
        <div className="relative flex h-full w-full flex-col items-center justify-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 400 150"
            preserveAspectRatio="xMidYMid slice"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              <path
                id="wallet-topographic-landform-a"
                d="M0-62c15-1 25 13 39 14s22 12 18 26 9 25 0 41-26 14-34 29-29 18-44 8-13-23-26-32-15-30-6-44 11-21 22-28 21-14 31-14Z"
              />
              <path
                id="wallet-topographic-landform-b"
                d="M-8-60c17-8 27 8 41 13s22 18 17 31 4 22-7 34-28 10-39 26-31 14-43 2-9-26-21-37-8-31 4-43 29-18 48-26Z"
              />
              <path
                id="wallet-topographic-landform-c"
                d="M4-59c12 7 29 3 38 16s8 25 17 36 4 27-10 35-20 21-35 31-34 4-41-10-24-18-29-33 1-27-4-40 8-26 23-30 27-11 41-5Z"
              />
              <path
                id="wallet-topographic-landform-d"
                d="M-3-63c19-4 30 12 43 23s19 25 10 39 1 27-12 38-28 4-41 17-34 7-43-8-4-27-17-40-7-31 6-42 33-24 54-27Z"
              />
              <path
                id="wallet-topographic-landform-e"
                d="M3-61c16 4 20 18 35 25s23 18 17 34 8 27-4 42-28 9-40 25-32 12-44 0-12-25-24-37-4-31 10-41 34-25 50-37Z"
              />
              <g id="wallet-topographic-set-a" fill="none" stroke="white" strokeOpacity=".16" strokeWidth="1">
                <use href="#wallet-topographic-landform-a" />
                <use href="#wallet-topographic-landform-a" transform="scale(.82)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.64)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.46)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.28)" />
              </g>
              <g id="wallet-topographic-set-b" fill="none" stroke="white" strokeOpacity=".16" strokeWidth="1">
                <use href="#wallet-topographic-landform-b" />
                <use href="#wallet-topographic-landform-b" transform="scale(.82)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.64)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.46)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.28)" />
              </g>
              <g id="wallet-topographic-set-c" fill="none" stroke="white" strokeOpacity=".16" strokeWidth="1">
                <use href="#wallet-topographic-landform-c" />
                <use href="#wallet-topographic-landform-c" transform="scale(.82)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.64)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.46)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.28)" />
              </g>
              <g id="wallet-topographic-set-d" fill="none" stroke="white" strokeOpacity=".16" strokeWidth="1">
                <use href="#wallet-topographic-landform-d" />
                <use href="#wallet-topographic-landform-d" transform="scale(.82)" />
                <use href="#wallet-topographic-landform-d" transform="scale(.64)" />
                <use href="#wallet-topographic-landform-d" transform="scale(.46)" />
                <use href="#wallet-topographic-landform-d" transform="scale(.28)" />
              </g>
              <g id="wallet-topographic-set-e" fill="none" stroke="white" strokeOpacity=".16" strokeWidth="1">
                <use href="#wallet-topographic-landform-e" />
                <use href="#wallet-topographic-landform-e" transform="scale(.82)" />
                <use href="#wallet-topographic-landform-e" transform="scale(.64)" />
                <use href="#wallet-topographic-landform-e" transform="scale(.46)" />
                <use href="#wallet-topographic-landform-e" transform="scale(.28)" />
              </g>
            </defs>
            <g>
              <use href="#wallet-topographic-set-a" transform="translate(-2 -1) scale(.38) rotate(-12)" />
              <use href="#wallet-topographic-set-b" transform="translate(65 -1) scale(.46) rotate(18)" />
              <use href="#wallet-topographic-set-c" transform="translate(132 -1) scale(.32) rotate(-8)" />
              <use href="#wallet-topographic-set-d" transform="translate(199 -1) scale(.42) rotate(16)" />
              <use href="#wallet-topographic-set-e" transform="translate(266 -1) scale(.35) rotate(-17)" />
              <use href="#wallet-topographic-set-a" transform="translate(333 -1) scale(.44) rotate(14)" />
              <use href="#wallet-topographic-set-b" transform="translate(400 -1) scale(.34) rotate(-21)" />

              <use href="#wallet-topographic-set-d" transform="translate(31 73) scale(.34) rotate(16)" />
              <use href="#wallet-topographic-set-e" transform="translate(98 73) scale(.44) rotate(-17)" />
              <use href="#wallet-topographic-set-a" transform="translate(165 73) scale(.31) rotate(-12)" />
              <use href="#wallet-topographic-set-b" transform="translate(232 73) scale(.45) rotate(18)" />
              <use href="#wallet-topographic-set-c" transform="translate(299 73) scale(.36) rotate(-8)" />
              <use href="#wallet-topographic-set-d" transform="translate(366 73) scale(.41) rotate(16)" />

              <use href="#wallet-topographic-set-c" transform="translate(-2 147) scale(.43) rotate(-8)" />
              <use href="#wallet-topographic-set-a" transform="translate(65 147) scale(.31) rotate(-12)" />
              <use href="#wallet-topographic-set-e" transform="translate(132 147) scale(.45) rotate(-17)" />
              <use href="#wallet-topographic-set-b" transform="translate(199 147) scale(.35) rotate(18)" />
              <use href="#wallet-topographic-set-d" transform="translate(266 147) scale(.42) rotate(16)" />
              <use href="#wallet-topographic-set-c" transform="translate(333 147) scale(.32) rotate(-8)" />
              <use href="#wallet-topographic-set-e" transform="translate(400 147) scale(.44) rotate(-17)" />
            </g>
          </svg>
          <span className="relative flex items-center gap-1 text-[14px] font-normal text-white/90">
            Available Balance
            <button
              type="button"
              onClick={() => setIsBalanceVisible((visible) => !visible)}
              aria-label={isBalanceVisible ? "Hide balance" : "Show balance"}
              aria-pressed={!isBalanceVisible}
              className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3" fill="none">
                <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" strokeWidth="1.5" />
                <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.5" />
                {!isBalanceVisible && (
                  <path d="m3 3 18 18" stroke="currentColor" strokeWidth="1.5" />
                )}
              </svg>
            </button>
          </span>
          <span className="relative mt-2 text-[36px] font-bold leading-none" aria-live="polite">
            {isLoading
              ? "Loading..."
              : isBalanceVisible
                ? formatNaira(wallet?.available_kobo ?? 0)
                : "₦••••••••"}
          </span>
        </div>
      </div>

      <div className="mx-9 mt-5 flex gap-5">
        <button
          type="button"
          onClick={() => {
            setError("");
            setNotice("");
            setIsAddMoneyOpen(true);
          }}
          className="inline-flex min-h-[52px] flex-1 items-center justify-center rounded-full border border-black bg-white px-4 text-sm font-semibold text-black shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
        >
          Add Money
        </button>
        <button
          type="button"
          onClick={() => setNotice("Wallet withdrawals are not available yet.")}
          className="inline-flex min-h-[52px] flex-1 items-center justify-center rounded-full border border-black bg-white px-4 text-sm font-semibold text-black shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
        >
          Withdraw
        </button>
      </div>

      {error && !isAddMoneyOpen && <p role="alert" className="mx-5 mt-3 text-xs text-red-700">{error}</p>}
      {notice && <p role="status" className="mx-5 mt-3 text-xs text-zinc-600">{notice}</p>}

      <div className="mx-5 mt-6 border-t border-[#f0f0f0]" />
      <section className="px-5 pt-5">
        <h2 className="text-[15px] font-semibold text-black">Recent Transactions</h2>
        {isLoading ? (
          <p className="flex h-[145px] items-center justify-center text-xs text-[#b8b8b8]">
            Loading transactions...
          </p>
        ) : !wallet?.transactions?.length ? (
          <p className="flex h-[145px] items-center justify-center text-xs text-[#b8b8b8]">
            No recent transactions.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-[#f1f1f1]">
            {wallet.transactions.map((transaction) => {
              const isCredit = transaction.direction === "credit";
              return (
                <li key={transaction.reference} className="flex items-center justify-between gap-3 px-[7px] py-5">
                  <span className="flex min-w-0 items-center gap-[13px]">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${isCredit ? "bg-[#e8ffe9] text-[#111]" : "bg-[#f0efff] text-[#4942a8]"}`}>
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]">
                        {isCredit ? (
                          <path d="M12 5v14m-6-6 6 6 6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        ) : (
                          <path d="M12 19V5m-6 6 6-6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        )}
                      </svg>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-medium text-[#222]">{transaction.title}</span>
                      <time className="mt-1 block text-[11px] text-[#888]" dateTime={transaction.created_at}>
                        {formatTransactionDate(transaction.created_at)}
                      </time>
                    </span>
                  </span>
                  <span className={`shrink-0 text-right text-[13px] font-semibold ${isCredit ? "text-[#008000]" : "text-[#111]"}`}>
                    {isCredit ? "+" : "-"}{formatTransactionAmount(transaction.amount_kobo)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {isAddMoneyOpen && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/40 sm:items-center">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="wallet-add-money-title"
            className="w-full max-w-md rounded-t-2xl bg-white p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 id="wallet-add-money-title" className="text-lg font-semibold text-zinc-950">Add Money</h2>
              <button
                type="button"
                onClick={() => setIsAddMoneyOpen(false)}
                aria-label="Close add money form"
                className="rounded-full p-1 text-zinc-600 hover:bg-zinc-100"
              >
                <Cancel01Icon size={22} />
              </button>
            </div>
            <form onSubmit={submitTopUp} className="mt-4 flex flex-col gap-3">
              <label className="sr-only" htmlFor="wallet-topup-amount-mobile">Amount in naira</label>
              <input
                id="wallet-topup-amount-mobile"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(formatMoneyInput(event.target.value))}
                placeholder="Amount in naira"
                className="min-w-0 rounded-xl border border-zinc-200 px-4 py-3"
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
            <p className="mt-3 text-xs text-zinc-500">Funds are added after payment verification.</p>
          </section>
        </div>
      )}
    </section>

    <main className="mx-auto hidden min-h-screen max-w-3xl px-4 pb-24 pt-24 sm:px-6 md:block">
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
            onChange={(event) => setAmount(formatMoneyInput(event.target.value))}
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
    </>
  );
}
