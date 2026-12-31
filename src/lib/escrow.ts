const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://bi-backend-1tf6.onrender.com";
const ESCROW_URL = `${API_URL}/api/escrow`;

export interface EscrowCartItem {
  product_id: number;
  title: string;
  seller_id: number;
  seller_username: string;
  seller_avatar_url: string | null;
  quantity: number;
  unit_price: string;
  unit_price_kobo: number;
}

export interface EscrowCheckout {
  id: string;
  payment_reference: string;
  total_kobo: number;
  status: "created" | "initializing" | "awaiting_payment" | "paid" | "expired" | "unmatched";
  expires_at: string;
  authorization_url: string;
}

export interface EscrowOrder {
  id: string;
  role: "buyer" | "seller";
  status: string;
  amount_kobo: number;
  commission_kobo: number;
  created_at: string;
  shipped_at: string | null;
  delivered_at: string | null;
  release_at: string | null;
  delivery_method: string;
  buyer_username: string;
  seller_username: string;
  delivery_full_name: string;
  delivery_address: string;
  delivery_phone: string;
  delivery_notes: string;
  checkout_status: string;
  conversation_id: number | null;
  items: Array<{
    title: string;
    quantity: number;
    unit_price_kobo: number;
  }>;
}

export interface WalletTopUp {
  id: string;
  amount_kobo: number;
  payment_reference: string;
  status: "created" | "initializing" | "awaiting_payment" | "paid" | "failed";
  authorization_url: string;
  created_at: string;
}

export interface WalletTransaction {
  reference: string;
  transaction_id: string;
  title: string;
  direction: "debit" | "credit";
  amount_kobo: number;
  created_at: string;
  destination?: string;
  account_number?: string;
  account_name?: string;
}

export interface Wallet {
  available_kobo: number;
  topups: WalletTopUp[];
  transactions: WalletTransaction[];
}

interface CartTargetItem {
  product_id: number;
  quantity: number;
}

const isCartTargetItem = (value: unknown): value is CartTargetItem =>
  typeof value === "object" &&
  value !== null &&
  "product_id" in value &&
  typeof value.product_id === "number" &&
  Number.isInteger(value.product_id) &&
  value.product_id > 0 &&
  "quantity" in value &&
  typeof value.quantity === "number" &&
  Number.isInteger(value.quantity) &&
  value.quantity > 0;

export class EscrowApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "EscrowApiError";
  }
}

const request = async <T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> => {
  const response = await fetch(`${ESCROW_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let message = `Escrow request failed (${response.status}).`;
    try {
      const payload: unknown = await response.json();
      if (
        typeof payload === "object" &&
        payload !== null &&
        "detail" in payload &&
        typeof payload.detail === "string"
      ) {
        message = payload.detail;
      }
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new EscrowApiError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
};

export const getEscrowCart = (token: string) =>
  request<{ items: EscrowCartItem[] }>("/cart/", token);

export const replaceEscrowCart = (token: string, items: Array<{
  product_id: number;
  quantity: number;
}>) =>
  request<{ items: EscrowCartItem[] }>("/cart/", token, {
    method: "PUT",
    body: JSON.stringify({ items }),
  });

export const mergeGuestCart = async (
  token: string,
  accountKey: string,
  guestItems: Array<{ product: { id: number }; quantity: number }>,
) => {
  const storageKey = `biMarketplace.escrowCartMerge.${accountKey}`;
  const pendingMerge = localStorage.getItem(storageKey);
  const guestTargets = guestItems
    .map(({ product, quantity }) => ({
      product_id: product.id,
      quantity,
    }))
    .sort((left, right) => left.product_id - right.product_id);
  const signature = (items: CartTargetItem[]) => JSON.stringify(items);
  const guestSignature = signature(guestTargets);
  let targetItems: CartTargetItem[];

  if (pendingMerge) {
    const saved: unknown = JSON.parse(pendingMerge);
    if (Array.isArray(saved) && saved.every(isCartTargetItem)) {
      targetItems = saved;
    } else if (
      typeof saved === "object" &&
      saved !== null &&
      "targetItems" in saved &&
      Array.isArray(saved.targetItems) &&
      saved.targetItems.every(isCartTargetItem) &&
      "sourceSignature" in saved &&
      typeof saved.sourceSignature === "string"
    ) {
      const savedTargetItems = saved.targetItems;
      targetItems =
        saved.sourceSignature === guestSignature ||
        signature(savedTargetItems) === guestSignature
          ? savedTargetItems
          : guestTargets;
    } else {
      throw new Error("Saved cart merge data is invalid. Please contact support.");
    }
  } else {
    const currentCart = await getEscrowCart(token);
    const quantities = new Map(
      currentCart.items.map((item) => [item.product_id, item.quantity]),
    );
    for (const item of guestItems) {
      quantities.set(
        item.product.id,
        (quantities.get(item.product.id) ?? 0) + item.quantity,
      );
    }
    targetItems = Array.from(quantities, ([product_id, quantity]) => ({
      product_id,
      quantity,
    })).sort((left, right) => left.product_id - right.product_id);
  }

  localStorage.setItem(
    storageKey,
    JSON.stringify({ sourceSignature: guestSignature, targetItems }),
  );

  try {
    return await replaceEscrowCart(token, targetItems);
  } catch (error) {
    if (
      error instanceof EscrowApiError &&
      error.status === 400 &&
      error.message === "You cannot purchase your own product."
    ) {
      localStorage.removeItem(storageKey);
    }
    throw error;
  }
};

/**
 * Records that the server cart now matches `items`, so the next merge replaces
 * the server cart with the device cart instead of adding the two together.
 */
export const markGuestCartMerged = (
  accountKey: string,
  items: Array<{ product_id: number; quantity: number }>,
) => {
  const targetItems = [...items].sort((left, right) => left.product_id - right.product_id);
  localStorage.setItem(
    `biMarketplace.escrowCartMerge.${accountKey}`,
    JSON.stringify({ sourceSignature: JSON.stringify(targetItems), targetItems }),
  );
};

export const clearGuestCartMerge = (accountKey: string) => {
  localStorage.removeItem(`biMarketplace.escrowCartMerge.${accountKey}`);
};

export const createEscrowCheckout = (
  token: string,
  idempotencyKey: string,
  delivery: { full_name: string; address: string; phone: string; notes: string },
) =>
  request<EscrowCheckout>("/checkouts/", token, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(delivery),
  });

export const getEscrowCheckout = (token: string, checkoutId: string) =>
  request<EscrowCheckout>(`/checkouts/${encodeURIComponent(checkoutId)}/`, token);

export const getEscrowOrders = (token: string, role: "buyer" | "seller") =>
  request<EscrowOrder[]>(`/orders/?role=${role}`, token);

export const getWallet = (token: string) =>
  request<Wallet>("/wallet/", token);

export const createWalletTopUp = (
  token: string,
  idempotencyKey: string,
  amountKobo: number,
) =>
  request<WalletTopUp>("/wallet/", token, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ amount_kobo: amountKobo }),
  });

export const getWalletTopUp = (token: string, topupId: string) =>
  request<WalletTopUp>(
    `/wallet/topups/${encodeURIComponent(topupId)}/`,
    token,
  );

export type ShipmentDetails =
  | { delivery_method: "meetup" }
  | { delivery_method: "dispatch"; rider_name: string; rider_phone: string };

export const shipEscrowOrder = (
  token: string,
  orderId: string,
  shipment: ShipmentDetails = { delivery_method: "meetup" },
) =>
  request<{ id: string; status: string; release_at: string | null }>(
    `/orders/${encodeURIComponent(orderId)}/ship/`,
    token,
    {
      method: "POST",
      body: JSON.stringify(shipment),
    },
  );

export interface BankAccount {
  id: number;
  bank_code?: string;
  bank_name: string;
  account_name: string;
  account_number: string;
  is_active: boolean;
  cooling_off_until: string | null;
}

export interface Payout {
  id: string;
  reference: string;
  amount_kobo: number;
  fee_kobo?: number;
  status: string;
  created_at?: string;
}

export const getBankAccounts = (token: string) =>
  request<{ accounts: BankAccount[] }>("/bank-accounts/", token);

export const createBankAccount = (
  token: string,
  account: {
    bank_code: string;
    bank_name: string;
    account_number: string;
    account_name: string;
  },
) =>
  request<BankAccount>("/bank-accounts/", token, {
    method: "POST",
    body: JSON.stringify(account),
  });

export const getPayouts = (token: string) =>
  request<{ available_kobo: number; payouts: Payout[] }>("/payouts/", token);

export const createPayout = (
  token: string,
  idempotencyKey: string,
  bankAccountId: number,
  amountKobo: number,
) =>
  request<Payout>("/payouts/", token, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ bank_account_id: bankAccountId, amount_kobo: amountKobo }),
  });

export const confirmEscrowReceipt = (token: string, orderId: string) =>
  request<{ id: string; status: string }>(
    `/orders/${encodeURIComponent(orderId)}/confirm-receipt/`,
    token,
    { method: "POST", body: JSON.stringify({}) },
  );

export const disputeEscrowOrder = (
  token: string,
  orderId: string,
  reason: string,
) =>
  request<{ id: number; order_id: string; status: string }>(
    `/orders/${encodeURIComponent(orderId)}/dispute/`,
    token,
    { method: "POST", body: JSON.stringify({ reason }) },
  );
