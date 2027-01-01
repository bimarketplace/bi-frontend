"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Cancel01Icon, Notification01Icon } from "hugeicons-react";
import {
  getNotifications,
  markNotificationRead,
  type MarketplaceNotification,
} from "@/lib/notifications";

const POLL_MS = 20_000;
const SHOW_MS = 10_000;

/** Shows a pop-up when a new order update arrives while the app is open. */
export default function OrderUpdatePopup() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const accessToken = session?.access_token;
  const [current, setCurrent] = useState<MarketplaceNotification | null>(null);
  const lastSeenId = useRef<number | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (status === "loading" || !accessToken) return;
    let active = true;

    const check = async () => {
      if (document.hidden) return;
      try {
        const list = await getNotifications(accessToken);
        if (!active) return;
        const newestId = list.reduce((max, n) => Math.max(max, n.id), 0);
        // The first check only sets the starting point, so old updates do not pop up.
        if (lastSeenId.current === null) {
          lastSeenId.current = newestId;
          return;
        }
        const fresh = list
          .filter((n) => n.kind === "order" && !n.is_read && n.id > (lastSeenId.current ?? 0))
          .sort((a, b) => b.id - a.id);
        lastSeenId.current = Math.max(lastSeenId.current, newestId);
        if (fresh.length === 0) return;
        setCurrent(fresh[0]);
        if (hideTimer.current) clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => setCurrent(null), SHOW_MS);
      } catch {
        // A missed check is retried on the next interval.
      }
    };

    void check();
    const interval = window.setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", check);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [accessToken, status]);

  if (!current) return null;

  const open = () => {
    const target = current.target_url;
    setCurrent(null);
    if (accessToken) void markNotificationRead(current.id, accessToken).catch(() => undefined);
    router.push(target.startsWith("/") && !target.startsWith("//") ? target : "/notifications");
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-0 z-[80] flex justify-center px-4"
      style={{ paddingTop: "calc(12px + env(safe-area-inset-top))" }}
    >
      <div className="flex w-full max-w-[400px] items-start gap-3 rounded-[24px] border border-black bg-white p-4 shadow-[0_3px_0_#000] animate-in fade-in slide-in-from-top-2 duration-300">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#eef7ee] text-[#008000]">
          <Notification01Icon size={20} strokeWidth={1.8} />
        </span>
        <button type="button" onClick={open} className="min-w-0 flex-1 text-left">
          <p className="text-[14px] font-semibold text-black">{current.title}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-[#555]">{current.message}</p>
          <p className="mt-2 text-[13px] font-semibold text-[#008000]">View order</p>
        </button>
        <button
          type="button"
          onClick={() => setCurrent(null)}
          aria-label="Dismiss"
          className="text-[#777]"
        >
          <Cancel01Icon size={18} strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
