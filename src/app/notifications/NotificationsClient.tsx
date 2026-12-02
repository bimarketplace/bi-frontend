"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft02Icon, Notification03Icon } from "hugeicons-react";
import Link from "next/link";
import { useRouter } from 'next/navigation';
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import { getAuthErrorMessage } from "@/lib/auth";
import {
    getNotifications,
    MarketplaceNotification,
    markNotificationRead,
} from "@/lib/notifications";

export default function NotificationsPage() {
    const router = useRouter();
    const { data: session, status: sessionStatus } = useSession();
    const accessToken = session?.access_token;
    const [notifications, setNotifications] = useState<MarketplaceNotification[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [retryCount, setRetryCount] = useState(0);
    const [openingId, setOpeningId] = useState<number | null>(null);

    useEffect(() => {
        if (sessionStatus === "loading" || !accessToken) return;
        let isActive = true;

        const loadNotifications = async () => {
            try {
                const result = await getNotifications(accessToken);
                if (isActive) {
                    setNotifications(result);
                    setLoadError("");
                }
            } catch (error) {
                if (isActive) {
                    console.error("Failed to load notifications:", error);
                    setLoadError(
                        getAuthErrorMessage(error, "Could not load notifications."),
                    );
                }
            } finally {
                if (isActive) setIsLoading(false);
            }
        };

        void loadNotifications();
        const interval = window.setInterval(() => {
            if (!document.hidden) void loadNotifications();
        }, 30_000);
        const handleFocus = () => void loadNotifications();
        window.addEventListener("focus", handleFocus);

        return () => {
            isActive = false;
            window.clearInterval(interval);
            window.removeEventListener("focus", handleFocus);
        };
    }, [accessToken, retryCount, sessionStatus]);

    const openNotification = async (notification: MarketplaceNotification) => {
        if (!accessToken || openingId !== null) return;
        setOpeningId(notification.id);
        try {
            if (!notification.is_read) {
                const updated = await markNotificationRead(notification.id, accessToken);
                setNotifications((current) =>
                    current.map((item) => item.id === updated.id ? updated : item),
                );
            }

            const target = notification.target_url;
            router.push(target.startsWith("/") && !target.startsWith("//") ? target : "/notifications");
        } catch (error) {
            console.error("Failed to open notification:", error);
            toast.error(getAuthErrorMessage(
                error,
                "Could not open this notification. Please try again.",
            ));
        } finally {
            setOpeningId(null);
        }
    };

    if (sessionStatus === "loading") {
        return (
            <main className="min-h-[100dvh] bg-white px-6 pt-24 text-center text-sm text-[#858585]">
                Loading notifications…
            </main>
        );
    }

    if (!accessToken) {
        return (
            <div className="min-h-screen bg-zinc-50 flex flex-col items-center justify-center p-6 text-center">
                <div className="w-16 h-16 bg-zinc-100 rounded-full flex items-center justify-center text-zinc-400 mb-4">
                    <Notification03Icon size={32} />
                </div>
                <h1 className="text-xl font-bold text-zinc-900 mb-2">Please sign in</h1>
                <p className="text-zinc-500 mb-6 font-medium">To view your activity and notifications, you need to be logged in.</p>
                <Link
                    href="/auth/account-type"
                    className="px-8 py-3 bg-[#008000] text-white rounded-xl font-bold shadow-lg shadow-[#008000]/20 hover:scale-[1.02] transition-transform"
                >
                    Sign In
                </Link>
            </div>
        );
    }

    return (
        <main className="min-h-[100dvh] bg-white text-black">
            <header className="sticky top-0 z-10 border-b border-[#dedede] bg-white pt-[env(safe-area-inset-top)]">
                <div className="flex h-[60px] items-center gap-[10px] px-[26px]">
                    <button 
                        onClick={() => router.back()}
                        aria-label="Go back"
                        className="flex h-8 w-5 shrink-0 items-center justify-center text-black"
                    >
                        <ArrowLeft02Icon size={20} />
                    </button>
                    <h1 className="text-[20px] font-semibold leading-6">Notifications</h1>
                </div>
            </header>

            <section aria-label="Notifications" className="mx-auto w-full max-w-[500px] px-[31px]">
                {isLoading ? (
                    <p className="py-8 text-center text-sm text-[#858585]">Loading notifications…</p>
                ) : loadError && notifications.length === 0 ? (
                    <div className="px-4 py-10 text-center">
                        <p role="alert" className="text-sm text-[#858585]">{loadError}</p>
                        <button
                            type="button"
                            onClick={() => {
                                setIsLoading(true);
                                setRetryCount((count) => count + 1);
                            }}
                            className="mt-4 text-sm font-semibold text-[#008000] underline"
                        >
                            Try again
                        </button>
                    </div>
                ) : notifications.length === 0 ? (
                    <p className="py-10 text-center text-[15px] leading-5 text-[#bdbdbd]">
                        Nothing to see here.
                    </p>
                ) : (
                    notifications.map((notification, index) => (
                    <button
                            type="button"
                            key={notification.id}
                            onClick={() => void openNotification(notification)}
                            disabled={openingId !== null}
                            aria-label={`${notification.is_read ? "" : "Unread: "}${notification.title}. ${notification.message}`}
                            className={`relative flex w-full gap-4 py-6 text-left disabled:cursor-wait ${
                                index < notifications.length - 1 ? 'border-b border-[#f0f0f0]' : ''
                            } ${notification.is_read ? 'text-[#858585]' : 'text-black'}`}
                        >
                            <span className="mt-[2px] flex h-[22px] w-[22px] shrink-0 items-center justify-center">
                                {notification.kind === "order" ? (
                                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none">
                                        <path d="M5.5 5.5h13A2.5 2.5 0 0 1 21 8v10.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5V8a2.5 2.5 0 0 1 2.5-2.5Z" stroke="currentColor" strokeWidth="1.5" />
                                        <path d="M3.5 9h17M7 15.5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                                    </svg>
                                ) : (
                                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none">
                                        <path d="M4 5.5h16v12H9l-5 3v-15Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                                        <path d="M7.5 9h9M7.5 13h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                                    </svg>
                                )}
                            </span>
                            <div className="min-w-0 flex-1">
                                <h2 className="text-[15px] font-semibold leading-5">
                                    {notification.title}
                                </h2>
                                <p className="mt-1 text-[14px] font-medium leading-5">{notification.message}</p>
                            </div>
                            {!notification.is_read && (
                                <span aria-label="Unread" className="absolute -right-[10px] top-[39px] h-[10px] w-[10px] rounded-full bg-[#008000]" />
                            )}
                    </button>
                    ))
                )}
                {!isLoading && loadError && notifications.length > 0 && (
                    <p role="status" className="py-3 text-center text-xs text-[#858585]">
                        Couldn’t refresh notifications. Showing saved results.
                    </p>
                )}
            </section>
        </main>
    );
}
