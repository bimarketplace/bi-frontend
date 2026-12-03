import axios from "axios";

const getApiUrl = () =>
  (process.env.NEXT_PUBLIC_API_URL || "https://bi-backend-1tf6.onrender.com")
    .replace(/\/+$/, "");

export interface MarketplaceNotification {
  id: number;
  kind: "order" | "message";
  title: string;
  message: string;
  target_url: string;
  is_read: boolean;
  created_at: string;
}

const isMarketplaceNotification = (
  value: unknown,
): value is MarketplaceNotification =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "number" &&
  "kind" in value &&
  (value.kind === "order" || value.kind === "message") &&
  "title" in value &&
  typeof value.title === "string" &&
  "message" in value &&
  typeof value.message === "string" &&
  "target_url" in value &&
  typeof value.target_url === "string" &&
  "is_read" in value &&
  typeof value.is_read === "boolean" &&
  "created_at" in value &&
  typeof value.created_at === "string";

const getNotificationList = (data: unknown): MarketplaceNotification[] => {
  if (
    Array.isArray(data) &&
    data.every(isMarketplaceNotification)
  ) {
    return data;
  }
  if (
    typeof data === "object" &&
    data !== null &&
    "results" in data &&
    Array.isArray(data.results) &&
    data.results.every(isMarketplaceNotification)
  ) {
    return data.results;
  }
  throw new Error("Notifications API returned an invalid list response.");
};

export const getNotifications = async (token: string) => {
  const response = await axios.get(`${getApiUrl()}/api/notifications/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return getNotificationList(response.data);
};

export const getUnreadNotificationCount = async (token: string) => {
  const response = await axios.get(
    `${getApiUrl()}/api/notifications/unread-count/`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const data: unknown = response.data;
  if (
    typeof data !== "object" ||
    data === null ||
    !("count" in data) ||
    typeof data.count !== "number" ||
    !Number.isInteger(data.count) ||
    data.count < 0
  ) {
    throw new Error("Notifications API returned an invalid unread count.");
  }
  return data.count;
};

export const markNotificationRead = async (id: number, token: string) => {
  const response = await axios.post(
    `${getApiUrl()}/api/notifications/${id}/read/`,
    {},
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!isMarketplaceNotification(response.data)) {
    throw new Error("Notifications API returned an invalid notification.");
  }
  return response.data;
};
