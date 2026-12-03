"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { getUnreadNotificationCount } from "@/lib/notifications";

const syncAppBadge = async (count: number) => {
  if (!("setAppBadge" in navigator) || !("clearAppBadge" in navigator)) return;

  if (count > 0) {
    await navigator.setAppBadge(count);
  } else {
    await navigator.clearAppBadge();
  }
};

export default function PwaNotificationBadge() {
  const { data: session, status } = useSession();
  const accessToken = session?.access_token;

  useEffect(() => {
    if (status === "loading") return;
    let active = true;

    const updateBadge = async () => {
      try {
        const unreadCount = accessToken
          ? await getUnreadNotificationCount(accessToken)
          : 0;
        if (active) await syncAppBadge(unreadCount);
      } catch (error) {
        if (active) {
          console.error("Could not update the PWA notification badge:", error);
        }
      }
    };

    const updateWhenVisible = () => {
      if (!document.hidden) void updateBadge();
    };

    void updateBadge();
    const interval = window.setInterval(updateWhenVisible, 60_000);
    window.addEventListener("focus", updateBadge);
    document.addEventListener("visibilitychange", updateWhenVisible);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", updateBadge);
      document.removeEventListener("visibilitychange", updateWhenVisible);
    };
  }, [accessToken, status]);

  return null;
}
