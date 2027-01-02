"use client";

import { useSession } from "next-auth/react";
import { useState, useEffect, type CSSProperties } from "react";
import { fetchConversations, Conversation, messagePreview } from "@/lib/chat";
import Link from "next/link";
import { Avatar } from "@/components/layout/Navbar";
import { usePathname } from "next/navigation";
import { Message02Icon } from "hugeicons-react";
import MessagePushNotifications from "@/components/chat/MessagePushNotifications";

export default function ChatLayoutClient({ children }: { children: React.ReactNode }) {
    const { data: session, status: sessionStatus } = useSession();
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [conversationLoadError, setConversationLoadError] = useState("");
    const pathname = usePathname();
    const accessToken = session?.access_token;

    useEffect(() => {
        if (sessionStatus === "loading") return;
        if (!accessToken) {
            setConversations([]);
            setConversationLoadError("");
            setIsLoading(false);
            return;
        }

        let isActive = true;
        setIsLoading(true);
        setConversationLoadError("");
        fetchConversations(accessToken)
            .then((data) => {
                if (isActive) setConversations(data);
            })
            .catch((err) => {
                if (isActive) {
                    console.error("Failed to fetch conversations", err);
                    setConversationLoadError("Could not load conversations. Please try again.");
                }
            })
            .finally(() => {
                if (isActive) setIsLoading(false);
            });

        return () => {
            isActive = false;
        };
    }, [accessToken, sessionStatus]);

    // Refresh the conversation list every 10 seconds.
    useEffect(() => {
        if (!accessToken) return;
        const interval = setInterval(() => {
            fetchConversations(accessToken)
                .then((data) => {
                    setConversations(data);
                    setConversationLoadError("");
                })
                .catch((err) => console.error("Failed to refresh conversations", err));
        }, 10000);
        return () => clearInterval(interval);
    }, [accessToken]);

    const user = session?.user;
    const currentUsername =
        (user as { username?: string } | undefined)?.username || user?.name;

    // Determine if we are on a mobile view and viewing a specific chat
    const isMobileChatView = pathname !== '/chat' && pathname.startsWith('/chat/');

    // Pin the open chat to the visible screen, so the keyboard cannot scroll the
    // header away or move the input: the height follows the on-screen area.
    const [visibleArea, setVisibleArea] = useState<{ top: number; height: number } | null>(null);
    useEffect(() => {
        const viewport = window.visualViewport;
        if (!isMobileChatView || !viewport) return;
        const update = () => {
            setVisibleArea({ top: viewport.offsetTop, height: viewport.height });
            window.scrollTo(0, 0);
        };
        update();
        viewport.addEventListener("resize", update);
        viewport.addEventListener("scroll", update);
        return () => {
            viewport.removeEventListener("resize", update);
            viewport.removeEventListener("scroll", update);
        };
    }, [isMobileChatView]);
    const chatViewportStyle: CSSProperties = visibleArea
        ? { position: "fixed", left: 0, right: 0, top: visibleArea.top, height: visibleArea.height }
        : { position: "fixed", inset: 0 };
    const isMobileConversationList = pathname === '/chat';
    const pageClassName = isMobileChatView
        ? "h-[100dvh] w-full overflow-hidden bg-white"
        : isMobileConversationList
        ? "flex h-[100dvh] w-full flex-col overflow-hidden bg-white pb-[calc(64px+env(safe-area-inset-bottom))] md:min-h-screen md:h-auto md:bg-[#FAFAFA] md:pt-[60px] md:pb-8"
        : "min-h-screen bg-[#FAFAFA] pt-[60px] pb-8 flex flex-col md:pt-20";
    const contentClassName = isMobileChatView
        ? "flex h-full min-h-0 w-full flex-col"
        : isMobileConversationList
        ? "flex min-h-0 flex-1 flex-col w-full md:flex-none md:h-[calc(100vh-9rem)] md:max-h-[870px]"
        : "flex-1 flex flex-col w-full h-[calc(100vh-9rem)] max-h-[870px]";

    return (
      <div className={`${pageClassName} flex flex-col`} style={isMobileChatView ? chatViewportStyle : undefined}>
    {isMobileConversationList && (
        <header className="flex h-[60px] shrink-0 items-center justify-center border-b border-[#dedede] text-[20px] font-semibold text-black md:hidden">
            Messages
        </header>
    )}
    <div className={contentClassName}>
        <div className={`relative flex h-full w-full flex-1 overflow-hidden bg-white ${isMobileChatView ? "" : "border border-gray-100 shadow-xl shadow-zinc-200/50"}`}>
            {/* Sidebar (Conversations List) */}
            <div className={`w-full md:w-[350px] lg:w-[400px] flex-shrink-0 border-r border-zinc-100 flex flex-col h-full bg-white transition-all ${isMobileChatView ? 'hidden md:flex' : 'flex'}`}>
                <div className="hidden p-6 border-b border-zinc-100 items-center gap-3 md:flex">
                    <Message02Icon size={24} className="text-[#008000]" />
                    <h2 className="text-2xl font-black text-zinc-900">Messages</h2>
                    {!isMobileChatView && (
                        <div className="ml-auto">
                            <MessagePushNotifications />
                        </div>
                    )}
                </div>
                <div className="flex-1 overflow-y-auto">
                    {isLoading ? (
                        <div className="p-6 text-center text-zinc-400 font-medium">Loading...</div>
                    ) : conversationLoadError ? (
                        <div role="alert" className="p-6 text-center text-sm text-red-600">
                            {conversationLoadError}
                        </div>
                    ) : conversations.length === 0 ? (
                        <div className="flex min-h-full w-full items-center justify-center p-6 text-center text-[15px] leading-5 text-[#bdbdbd] md:font-medium md:text-zinc-500">
                            <p>
                                Nothing to see here.
                                <br />
                                You haven’t started a conversation.
                            </p>
                        </div>
                    ) : (
                        conversations.map(conv => {
                            const otherUser = conv.participants.find(p => p.username !== currentUsername) || conv.participants[0];
                            const isActive = pathname === `/chat/${conv.id}`;

                            return (
                                <Link 
                                    key={conv.id} 
                                    href={`/chat/${conv.id}`}
                                    className={`flex items-center gap-4 p-4 border-b border-zinc-50 transition-colors hover:bg-zinc-50 ${isActive ? 'bg-zinc-50 border-l-4 border-l-[#008000]' : 'border-l-4 border-l-transparent'}`}
                                >
                                    <Avatar name={otherUser?.username || "User"} src={otherUser?.avatar_url} size="md" />
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-baseline mb-1">
                                            <h3 className="font-bold text-zinc-900 truncate">{otherUser?.username}</h3>
                                            {conv.last_message && (
                                                <span className="text-xs font-medium text-zinc-400 shrink-0 ml-2">
                                                    {new Date(conv.last_message.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex justify-between items-center gap-2">
                                            <p className={`text-sm truncate font-medium ${conv.unread_count > 0 ? 'text-zinc-900 font-bold' : 'text-zinc-500'}`}>
                                                {conv.last_message
                                                    ? (conv.last_message.sender?.username === currentUsername
                                                        ? `You: ${messagePreview(conv.last_message)}`
                                                        : conv.last_message.sender
                                                            ? messagePreview(conv.last_message)
                                                            : `Transaction: ${conv.last_message.body}`)
                                                    : (conv.order
                                                        ? `Order - ${conv.order.status.replace(/_/g, " ")}`
                                                        : conv.product
                                                            ? `Inquiring about ${conv.product.name}`
                                                            : "Started a conversation")}
                                            </p>
                                            {conv.unread_count > 0 && (
                                                <span className="bg-[#008000] text-white text-[10px] font-bold w-5 h-5 flex items-center justify-center rounded-full flex-shrink-0">
                                                    {conv.unread_count}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </Link>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Main Chat Area */}
            <div className={`flex min-h-0 flex-1 flex-col h-full bg-zinc-50/30 ${isMobileChatView ? 'flex' : 'hidden md:flex'}`}>
                {children}
            </div>
        </div>
    </div>
</div>
    );
}
