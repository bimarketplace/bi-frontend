"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Notification01Icon } from "hugeicons-react";
import {
  getNotifications,
  markNotificationRead,
  type MarketplaceNotification,
} from "@/lib/notifications";

const POLL_MS = 20_000;

/** Shows a bottom sheet when a new order update arrives while the app is open. */
export default function OrderUpdatePopup() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const accessToken = session?.access_token;
  const [current, setCurrent] = useState<MarketplaceNotification | null>(null);
  const lastSeenId = useRef<number | null>(null);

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
    <div className="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby="order-update-title">
      <button
        type="button"
        aria-label="Close"
        onClick={() => setCurrent(null)}
        className="absolute inset-0 bg-black/40 animate-in fade-in duration-200"
      />
      <div
        className="relative w-full max-w-[480px] rounded-t-[28px] bg-white px-5 pt-3 animate-in slide-in-from-bottom duration-300 sm:mb-6 sm:rounded-[28px]"
        style={{ paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[#e2e2e2] sm:hidden" />
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#eef7ee] text-[#008000]">
          <Notification01Icon size={26} strokeWidth={1.8} />
        </span>
        <h2 id="order-update-title" className="mt-4 text-center text-[20px] font-semibold text-black">
          {current.title}
        </h2>
        <p className="mx-auto mt-2 max-w-[340px] text-center text-[14px] leading-relaxed text-[#555]">
          {current.message}
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={open}
            className="h-[52px] w-full rounded-full border border-black bg-[#008000] text-[14px] font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
          >
            View order
          </button>
          <button
            type="button"
            onClick={() => setCurrent(null)}
            className="h-[52px] w-full rounded-full border border-black bg-white text-[14px] font-semibold text-zinc-950 shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
