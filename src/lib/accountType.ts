// The account type chosen before sign-up. The backend has one kind of account, so this
// only shapes onboarding: vendors land on their profile to set up their store.
export type AccountType = "personal" | "business";

export const ACCOUNT_TYPE_KEY = "biMarketplace.accountType";

export const saveAccountType = (type: AccountType) => {
  localStorage.setItem(ACCOUNT_TYPE_KEY, type);
};

export const takeAccountType = (): AccountType | null => {
  const value = localStorage.getItem(ACCOUNT_TYPE_KEY);
  localStorage.removeItem(ACCOUNT_TYPE_KEY);
  return value === "business" || value === "personal" ? value : null;
};
