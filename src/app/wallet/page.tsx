"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { ArrowLeft02Icon, Cancel01Icon, Download04Icon } from "hugeicons-react";
import {
  createWalletTopUp,
  getWallet,
  getWalletTopUp,
  Wallet as WalletData,
} from "@/lib/escrow";
import { formatMoneyInput, sanitizeMoneyValue } from "@/lib/money";
import { RESUME_CHECKOUT_KEY, TOP_UP_FAILED_MESSAGE, TOP_UP_PENDING_MESSAGE } from "@/lib/checkoutResume";
import { useCart } from "@/context/CartContext";
import WithdrawDialog from "@/components/wallet/WithdrawDialog";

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

const getTransactionDetailTitle = (title: string) =>
  title === "Withdrawal" ? "Wallet Withdrawal" : title;

const formatTransactionDetailDate = (value: string) => {
  const date = new Date(value);
  const dateLabel = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const timeLabel = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${dateLabel} • ${timeLabel}`;
};

function TransactionDetailsContent({
  transaction,
}: {
  transaction: WalletData["transactions"][number];
}) {
  const [copied, setCopied] = useState(false);
  const [isSavingReceipt, setIsSavingReceipt] = useState(false);
  const receiptRef = useRef<HTMLDivElement>(null);
  const isCredit = transaction.direction === "credit";
  const transactionId = `#${transaction.transaction_id}`;
  const rows = [
    {
      label: isCredit ? "Amount Received:" : "Amount Debited:",
      value: formatNaira(transaction.amount_kobo),
    },
    ...(transaction.destination
      ? [{ label: "Destination:", value: transaction.destination }]
      : []),
    ...(transaction.account_number
      ? [{ label: "Account Number:", value: transaction.account_number }]
      : []),
    ...(transaction.account_name
      ? [{ label: "Account Name:", value: transaction.account_name }]
      : []),
    { label: "Transaction ID:", value: transactionId },
    { label: "Date & Time:", value: formatTransactionDetailDate(transaction.created_at) },
  ];

  const copyTransactionId = async () => {
    try {
      await navigator.clipboard.writeText(transactionId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch (error) {
      console.error("Could not copy transaction ID:", error);
    }
  };

  // Saves the receipt as an image, with the BI header and footer that only show in the file.
  const downloadReceipt = async () => {
    if (!receiptRef.current || isSavingReceipt) return;
    setIsSavingReceipt(true);
    try {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const dataUrl = await toPng(receiptRef.current, {
        backgroundColor: "#ffffff",
        pixelRatio: 2,
        filter: (node) => !(node instanceof HTMLElement && node.dataset.receiptHide === "true"),
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `bi-receipt-${transaction.transaction_id}.png`;
      link.click();
    } catch (error) {
      console.error("Could not save the receipt:", error);
    } finally {
      setIsSavingReceipt(false);
    }
  };

  return (
    <>
    <div ref={receiptRef} className="bg-white">
      {isSavingReceipt && (
        <div className="flex items-center justify-between px-5 pt-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/images/bi.png" alt="BI Marketplace" className="h-10 w-10 object-contain" />
          <span className="text-[14px] font-semibold text-[#333]">Transaction Receipt</span>
        </div>
      )}
      <div className="flex flex-col items-center pt-[22px]">
        <svg aria-hidden="true" viewBox="0 0 64 64" className="h-[64px] w-[64px]">
          <path
            d="M32 2c4 0 5.7 5.7 9.4 7.3s9.3-1.6 12.1 1.2-.4 8.4 1.2 12.1S62 28 62 32s-5.7 5.7-7.3 9.4 1.6 9.3-1.2 12.1-8.4-.4-12.1 1.2S36 62 32 62s-5.7-5.7-9.4-7.3-9.3 1.6-12.1-1.2.4-8.4-1.2-12.1S2 36 2 32s5.7-5.7 7.3-9.4-1.6-9.3 1.2-12.1 8.4.4 12.1-1.2S28 2 32 2Z"
            fill="#008000"
          />
          <path
            d="m22 33 7 7 14-16"
            fill="none"
            stroke="white"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <h2 className="mt-5 text-[18px] font-semibold text-[#111]">
          {getTransactionDetailTitle(transaction.title)}
        </h2>
        <p className="mt-1 text-[14px] text-[#888]">
          {isCredit ? "+" : "-"}{formatTransactionAmount(transaction.amount_kobo)}
        </p>
      </div>

      <section className="mt-[62px] px-5 pb-6">
        <h3 className="mb-3 text-[14px] font-semibold text-[#333]">
          Transaction Breakdown
        </h3>
        <div className="rounded-[32px] border border-[#e3e3e3] bg-[#fafafa] px-[13px] py-1">
          {rows.map(({ label, value }) => (
            <div
              key={label}
              className="flex min-h-[49px] items-center justify-between gap-3 text-[14px] text-[#414141]"
            >
              <span className="shrink-0">{label}</span>
              {label === "Transaction ID:" ? (
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{value}</span>
                  <button
                    type="button"
                    data-receipt-hide="true"
                    onClick={copyTransactionId}
                    aria-label={copied ? "Transaction ID copied" : "Copy transaction ID"}
                    className="shrink-0 rounded p-1 text-[#343c50] hover:bg-zinc-200"
                  >
                    {copied ? (
                      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none">
                        <path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none">
                        <rect x="7" y="3" width="9" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
                        <path d="M4 6v10.5A1.5 1.5 0 0 0 5.5 18H13" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                      </svg>
                    )}
                  </button>
                </span>
              ) : (
                <span className="min-w-0 text-right">{value}</span>
              )}
            </div>
          ))}
        </div>
        {isSavingReceipt && (
          <p className="mt-6 text-center text-[12px] text-[#888]">
            BI Marketplace · Payments protected by BI Escrow · bimarketplace.org
          </p>
        )}
      </section>
    </div>
      <div className="px-5 pb-8">
        <button
          type="button"
          onClick={() => void downloadReceipt()}
          disabled={isSavingReceipt}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full border border-black bg-white text-[14px] font-semibold text-zinc-950 shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5 disabled:opacity-60"
        >
          <Download04Icon size={18} strokeWidth={1.8} />
          {isSavingReceipt ? "Saving receipt..." : "Download receipt"}
        </button>
      </div>
    </>
  );
}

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
  const [selectedTransaction, setSelectedTransaction] =
    useState<WalletData["transactions"][number] | null>(null);
  const [amount, setAmount] = useState("");
  const [isBalanceVisible, setIsBalanceVisible] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAddMoneyOpen, setIsAddMoneyOpen] = useState(false);
  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { openCart, itemCount } = useCart();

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
              if (localStorage.getItem(RESUME_CHECKOUT_KEY)) {
                localStorage.removeItem(RESUME_CHECKOUT_KEY);
                setNotice("Top-up confirmed. Taking you back to checkout.");
                openCart({ checkout: true });
              } else {
                setNotice("Top-up confirmed and added to your wallet.");
              }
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
    // openCart is a fresh function each render; the wallet only reloads when the session changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, sessionStatus]);

  const openWithdraw = () => {
    setError("");
    setNotice("");
    setIsWithdrawOpen(true);
  };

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
      for (let attempt = 0; !topup.authorization_url && topup.status !== "paid" && topup.status !== "failed" && attempt < 10; attempt += 1) {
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
        // Start fresh next time instead of returning this stuck or failed top-up again.
        localStorage.removeItem(TOP_UP_KEY);
        throw new Error(topup.status === "failed" ? TOP_UP_FAILED_MESSAGE : TOP_UP_PENDING_MESSAGE);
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
        {selectedTransaction ? (
          <button
            type="button"
            onClick={() => setSelectedTransaction(null)}
            aria-label="Back to wallet"
            className="text-black"
          >
            <ArrowLeft02Icon size={18} strokeWidth={1.8} />
          </button>
        ) : (
            <Link href="/profile" aria-label="Back to profile" className="text-black">
              <ArrowLeft02Icon size={18} strokeWidth={1.8} />
          </Link>
        )}
        <h1 className="text-[20px] font-semibold text-black">
          {selectedTransaction ? "Transaction Details" : "My Wallet"}
        </h1>
      </header>

      {selectedTransaction ? (
        <TransactionDetailsContent
          key={selectedTransaction.reference}
          transaction={selectedTransaction}
        />
      ) : (
      <>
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
            </defs>
            <g fill="none" stroke="white" strokeOpacity=".16" strokeWidth="1">
              <g transform="translate(24 76) rotate(-12)">
                <use href="#wallet-topographic-landform-a" />
                <use href="#wallet-topographic-landform-a" transform="scale(.91)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.82)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.73)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.64)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.55)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.46)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.37)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.28)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.19)" />
              </g>
              <g transform="translate(124 4) rotate(18)">
                <use href="#wallet-topographic-landform-b" />
                <use href="#wallet-topographic-landform-b" transform="scale(.91)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.82)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.73)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.64)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.55)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.46)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.37)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.28)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.19)" />
              </g>
              <g transform="translate(232 87) rotate(-8)">
                <use href="#wallet-topographic-landform-c" />
                <use href="#wallet-topographic-landform-c" transform="scale(.91)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.82)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.73)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.64)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.55)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.46)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.37)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.28)" />
                <use href="#wallet-topographic-landform-c" transform="scale(.19)" />
              </g>
              <g transform="translate(365 24) rotate(14)">
                <use href="#wallet-topographic-landform-a" />
                <use href="#wallet-topographic-landform-a" transform="scale(.91)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.82)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.73)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.64)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.55)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.46)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.37)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.28)" />
                <use href="#wallet-topographic-landform-a" transform="scale(.19)" />
              </g>
              <g transform="translate(368 153) rotate(-21)">
                <use href="#wallet-topographic-landform-b" />
                <use href="#wallet-topographic-landform-b" transform="scale(.91)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.82)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.73)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.64)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.55)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.46)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.37)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.28)" />
                <use href="#wallet-topographic-landform-b" transform="scale(.19)" />
              </g>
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
          onClick={openWithdraw}
          className="inline-flex min-h-[52px] flex-1 items-center justify-center rounded-full border border-black bg-white px-4 text-sm font-semibold text-black shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
        >
          Withdraw
        </button>
      </div>

      {error && !isAddMoneyOpen && <p role="alert" className="mx-5 mt-3 text-xs text-red-700">{error}</p>}
      {notice && <p role="status" className="mx-5 mt-3 text-xs text-zinc-600">{notice}</p>}
      {itemCount > 0 && (
        <button
          type="button"
          onClick={() => openCart({ checkout: true })}
          className="mx-5 mt-3 text-xs font-semibold text-[#008000] underline"
        >
          Continue checkout ({itemCount} {itemCount === 1 ? "item" : "items"} in cart)
        </button>
      )}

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
                <li key={transaction.reference}>
                  <button
                    type="button"
                    onClick={() => setSelectedTransaction(transaction)}
                    aria-label={`View ${getTransactionDetailTitle(transaction.title)} details`}
                    className="flex w-full items-center justify-between gap-3 px-[7px] py-5 text-left transition-colors hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#008000]"
                  >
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
                  </button>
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
      </>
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
        {itemCount > 0 && (
          <button
            type="button"
            onClick={() => openCart({ checkout: true })}
            className="mt-3 text-sm font-semibold text-[#008000] underline"
          >
            Continue checkout ({itemCount} {itemCount === 1 ? "item" : "items"} in cart)
          </button>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-zinc-950">Withdraw funds</h2>
            <p className="mt-1 text-sm text-zinc-600">Send your available balance to your bank account.</p>
          </div>
          <button
            type="button"
            onClick={openWithdraw}
            className="rounded-full border border-black bg-white px-6 py-3 text-sm font-semibold text-black shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
          >
            Withdraw
          </button>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-zinc-100 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold text-zinc-950">Recent transactions</h2>
        {isLoading ? (
          <p className="mt-4 text-sm text-zinc-500">Loading wallet activity...</p>
        ) : !wallet?.transactions?.length ? (
          <p className="mt-4 text-sm text-zinc-500">No recent transactions.</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-100">
            {wallet.transactions.map((transaction) => (
              <li key={transaction.reference}>
                <button
                  type="button"
                  onClick={() => setSelectedTransaction(transaction)}
                  aria-label={`View ${getTransactionDetailTitle(transaction.title)} details`}
                  className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left text-sm hover:bg-zinc-50"
                >
                  <span className="font-medium text-zinc-800">{transaction.title}</span>
                  <span className={`font-semibold ${transaction.direction === "credit" ? "text-[#008000]" : "text-zinc-900"}`}>
                    {transaction.direction === "credit" ? "+" : "-"}{formatTransactionAmount(transaction.amount_kobo)}
                  </span>
                  <time className="text-xs text-zinc-400" dateTime={transaction.created_at}>
                    {formatTransactionDate(transaction.created_at)}
                  </time>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
    {isWithdrawOpen && accessToken && (
      <WithdrawDialog
        accessToken={accessToken}
        onClose={() => setIsWithdrawOpen(false)}
        onWithdrawn={() => void refreshWallet()}
      />
    )}
    {selectedTransaction && (
      <div className="fixed inset-0 z-[130] hidden items-center justify-center bg-black/40 p-6 md:flex">
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-transaction-details-title"
          className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white pb-4 shadow-xl"
        >
          <header className="flex h-[60px] items-center gap-3 border-b border-[#e5e5e5] px-5">
            <button
              type="button"
              onClick={() => setSelectedTransaction(null)}
              aria-label="Close transaction details"
              className="text-black"
            >
              <ArrowLeft02Icon size={18} strokeWidth={1.8} />
            </button>
            <h2 id="wallet-transaction-details-title" className="text-[20px] font-semibold text-black">
              Transaction Details
            </h2>
          </header>
          <TransactionDetailsContent
            key={selectedTransaction.reference}
            transaction={selectedTransaction}
          />
        </section>
      </div>
    )}
    </>
  );
}
