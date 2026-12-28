"use client";

import { FormEvent, useEffect, useState } from "react";
import { Cancel01Icon } from "hugeicons-react";
import {
  BankAccount,
  Payout,
  createBankAccount,
  createPayout,
  getBankAccounts,
  getPayouts,
} from "@/lib/escrow";
import { NIGERIAN_BANKS } from "@/lib/banks";
import { formatMoneyInput, sanitizeMoneyValue } from "@/lib/money";

const PAYOUT_KEY = "biMarketplace.payoutIdempotencyKey";

// Read outside render: used only when withdrawal details arrive.
const currentTime = () => Date.now();

const formatNaira = (kobo: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(kobo / 100);

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const parseNairaToKobo = (value: string) => {
  const trimmed = sanitizeMoneyValue(value);
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  const amount = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
};

const payoutStatusLabel = (status: string) =>
  status.split("_").join(" ").replace(/^\w/, (letter) => letter.toUpperCase());

const inputClass =
  "w-full rounded-xl border border-zinc-200 px-4 py-3 text-sm text-zinc-900 outline-none focus:border-[#008000]";

export default function WithdrawDialog({
  accessToken,
  onClose,
  onWithdrawn,
}: {
  accessToken: string;
  onClose: () => void;
  onWithdrawn: () => void;
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [availableKobo, setAvailableKobo] = useState(0);
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [isAddingAccount, setIsAddingAccount] = useState(false);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);

  const activeAccount = accounts.find((account) => account.is_active) ?? null;
  const coolingOffUntil = activeAccount?.cooling_off_until
    ? new Date(activeAccount.cooling_off_until)
    : null;
  // Checked against the time the details were loaded, so render stays pure.
  const isCoolingOff = coolingOffUntil !== null && coolingOffUntil.getTime() > loadedAt;
  const showAccountForm = isAddingAccount || (!isLoading && !activeAccount);

  const load = async () => {
    const [accountData, payoutData] = await Promise.all([
      getBankAccounts(accessToken),
      getPayouts(accessToken),
    ]);
    setAccounts(accountData.accounts);
    setPayouts(payoutData.payouts);
    setAvailableKobo(payoutData.available_kobo);
    setLoadedAt(currentTime());
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [accountData, payoutData] = await Promise.all([
          getBankAccounts(accessToken),
          getPayouts(accessToken),
        ]);
        if (!active) return;
        setAccounts(accountData.accounts);
        setPayouts(payoutData.payouts);
        setAvailableKobo(payoutData.available_kobo);
        setLoadedAt(currentTime());
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Could not load withdrawal details.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [accessToken]);

  const submitAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    const bank = NIGERIAN_BANKS.find((option) => option.code === bankCode);
    if (!bank) {
      setError("Choose your bank.");
      return;
    }
    if (!/^\d{10}$/.test(accountNumber)) {
      setError("Enter your 10-digit account number.");
      return;
    }
    if (!accountName.trim()) {
      setError("Enter the name on the account.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setNotice("");
    try {
      await createBankAccount(accessToken, {
        bank_code: bank.code,
        bank_name: bank.name,
        account_number: accountNumber,
        account_name: accountName.trim(),
      });
      await load();
      setIsAddingAccount(false);
      setAccountNumber("");
      setAccountName("");
      setNotice("Bank account saved. For your security, new accounts can receive withdrawals after 24 hours.");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not save this bank account.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitPayout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeAccount || isSubmitting) return;
    const amountKobo = parseNairaToKobo(amount);
    if (amountKobo === null) {
      setError("Enter a valid amount greater than zero.");
      return;
    }
    if (amountKobo > availableKobo) {
      setError("This is more than your available balance.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setNotice("");
    try {
      const saved = localStorage.getItem(PAYOUT_KEY);
      let idempotencyKey: string | null = null;
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (
          typeof parsed === "object" &&
          parsed !== null &&
          "amountKobo" in parsed &&
          parsed.amountKobo === amountKobo &&
          "accountId" in parsed &&
          parsed.accountId === activeAccount.id &&
          "key" in parsed &&
          typeof parsed.key === "string"
        ) {
          idempotencyKey = parsed.key;
        }
      }
      if (!idempotencyKey) {
        idempotencyKey = crypto.randomUUID();
        localStorage.setItem(
          PAYOUT_KEY,
          JSON.stringify({ amountKobo, accountId: activeAccount.id, key: idempotencyKey }),
        );
      }

      await createPayout(accessToken, idempotencyKey, activeAccount.id, amountKobo);
      localStorage.removeItem(PAYOUT_KEY);
      setAmount("");
      await load();
      setNotice(`Withdrawal of ${formatNaira(amountKobo)} requested. It will arrive in ${activeAccount.bank_name} shortly.`);
      onWithdrawn();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not request this withdrawal.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center bg-black/40 sm:items-center">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-withdraw-title"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="wallet-withdraw-title" className="text-lg font-semibold text-zinc-950">Withdraw</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close withdraw form"
            className="rounded-full p-1 text-zinc-600 hover:bg-zinc-100"
          >
            <Cancel01Icon size={22} />
          </button>
        </div>

        {isLoading ? (
          <p className="py-10 text-center text-sm text-zinc-500">Loading withdrawal details...</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-zinc-600">
              Available to withdraw:{" "}
              <span className="font-semibold text-zinc-950">{formatNaira(availableKobo)}</span>
            </p>

            {showAccountForm ? (
              <form onSubmit={submitAccount} className="mt-4 flex flex-col gap-3">
                <h3 className="text-sm font-semibold text-zinc-900">
                  {activeAccount ? "Change bank account" : "Add a bank account"}
                </h3>
                <label className="sr-only" htmlFor="withdraw-bank">Bank</label>
                <select
                  id="withdraw-bank"
                  value={bankCode}
                  onChange={(event) => setBankCode(event.target.value)}
                  className={`${inputClass} bg-white`}
                >
                  <option value="">Select your bank</option>
                  {NIGERIAN_BANKS.map((bank) => (
                    <option key={bank.code} value={bank.code}>{bank.name}</option>
                  ))}
                </select>
                <label className="sr-only" htmlFor="withdraw-account-number">Account number</label>
                <input
                  id="withdraw-account-number"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={10}
                  value={accountNumber}
                  onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="10-digit account number"
                  className={inputClass}
                />
                <label className="sr-only" htmlFor="withdraw-account-name">Account name</label>
                <input
                  id="withdraw-account-name"
                  autoComplete="name"
                  value={accountName}
                  onChange={(event) => setAccountName(event.target.value)}
                  placeholder="Name on the account"
                  className={inputClass}
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-full bg-[#008000] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {isSubmitting ? "Verifying account..." : "Save bank account"}
                </button>
                {activeAccount && (
                  <button
                    type="button"
                    onClick={() => setIsAddingAccount(false)}
                    className="text-sm font-medium text-[#008000]"
                  >
                    Keep {activeAccount.bank_name} {activeAccount.account_number}
                  </button>
                )}
              </form>
            ) : activeAccount ? (
              <>
                <div className="mt-4 rounded-xl border border-zinc-200 bg-[#fafafa] px-4 py-3">
                  <p className="text-sm font-semibold text-zinc-900">{activeAccount.account_name}</p>
                  <p className="mt-1 text-xs text-zinc-600">
                    {activeAccount.bank_name} · {activeAccount.account_number}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setNotice("");
                      setIsAddingAccount(true);
                    }}
                    className="mt-2 text-xs font-semibold text-[#008000]"
                  >
                    Change bank account
                  </button>
                </div>

                {isCoolingOff && coolingOffUntil && (
                  <p role="status" className="mt-3 text-xs text-[#9a5600]">
                    This account can receive withdrawals from {formatDateTime(coolingOffUntil.toISOString())}.
                  </p>
                )}

                <form onSubmit={submitPayout} className="mt-4 flex flex-col gap-3">
                  <label className="sr-only" htmlFor="withdraw-amount">Amount in naira</label>
                  <input
                    id="withdraw-amount"
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => setAmount(formatMoneyInput(event.target.value))}
                    placeholder="Amount in naira"
                    className={inputClass}
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting || isCoolingOff || availableKobo <= 0}
                    className="rounded-full bg-[#008000] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {isSubmitting ? "Requesting withdrawal..." : "Withdraw to bank"}
                  </button>
                </form>
              </>
            ) : null}

            {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
            {notice && <p role="status" className="mt-3 text-sm text-emerald-700">{notice}</p>}

            {payouts.length > 0 && (
              <section className="mt-6 border-t border-[#f0f0f0] pt-4">
                <h3 className="text-sm font-semibold text-zinc-900">Recent withdrawals</h3>
                <ul className="mt-2 divide-y divide-zinc-100">
                  {payouts.slice(0, 5).map((payout) => (
                    <li key={payout.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <span className="min-w-0">
                        <span className="block font-medium text-zinc-800">{formatNaira(payout.amount_kobo)}</span>
                        {payout.created_at && (
                          <time className="text-xs text-zinc-400" dateTime={payout.created_at}>
                            {formatDateTime(payout.created_at)}
                          </time>
                        )}
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-zinc-600">
                        {payoutStatusLabel(payout.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </section>
    </div>
  );
}
