// Kept on the device so a buyer who tops up mid-checkout comes back to the same order.
export const DELIVERY_DRAFT_KEY = "biMarketplace.deliveryDraft";
export const RESUME_CHECKOUT_KEY = "biMarketplace.resumeCheckout";

// Shown when a wallet top-up cannot reach Paystack checkout. No money moves in either case.
export const TOP_UP_FAILED_MESSAGE =
  "Paystack couldn't start this payment, so no money was taken. Try a smaller amount, or contact support if it keeps happening.";
export const TOP_UP_PENDING_MESSAGE =
  "Payment setup is taking longer than usual. No money was taken. Please try again in a minute.";
