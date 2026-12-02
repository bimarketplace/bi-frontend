"use client";

import React from "react";
import { ArrowLeft02Icon, Notification03Icon } from "hugeicons-react";
import Link from "next/link";
import { useRouter } from 'next/navigation';
import { useSession } from "next-auth/react";

export default function NotificationsPage() {
    const router = useRouter();
    const { data: session } = useSession();

    if (!session) {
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

    const notifications = [
        {
            id: 1,
            type: 'security',
            title: 'Security Alert',
            message: 'New sign in detected in Kaduna, Nigeria.',
            isRead: false,
        },
        {
            id: 2,
            type: 'order',
            title: 'Order Status',
            message: 'You placed an order for “Macbook Pro 14 inches”.',
            isRead: true,
        }
    ];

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
                {notifications.map((notification, index) => (
                    <article
                            key={notification.id}
                            className={`relative flex gap-4 py-6 ${
                                index < notifications.length - 1 ? 'border-b border-[#f0f0f0]' : ''
                            } ${notification.isRead ? 'text-[#858585]' : 'text-black'}`}
                        >
                            <span className="mt-[2px] flex h-[22px] w-[22px] shrink-0 items-center justify-center">
                                {notification.type === 'security' ? (
                                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none">
                                        <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.7" />
                                        <path d="M12 7.5v5.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                                        <circle cx="12" cy="16.3" r="0.9" fill="currentColor" />
                                    </svg>
                                ) : (
                                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none">
                                        <path d="M5.5 5.5h13A2.5 2.5 0 0 1 21 8v10.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5V8a2.5 2.5 0 0 1 2.5-2.5Z" stroke="currentColor" strokeWidth="1.5" />
                                        <path d="M3.5 9h17M7 15.5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                                    </svg>
                                )}
                            </span>
                            <div className="min-w-0 flex-1">
                                <h2 className="text-[15px] font-semibold leading-5">
                                    {notification.title}
                                </h2>
                                <p className="mt-1 text-[14px] font-medium leading-5">
                                    {notification.message}
                                </p>
                            </div>
                            {!notification.isRead && (
                                <span aria-label="Unread" className="absolute -right-[10px] top-[39px] h-[10px] w-[10px] rounded-full bg-[#008000]" />
                            )}
                    </article>
                ))}
            </section>
        </main>
    );
}
