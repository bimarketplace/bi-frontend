"use client";

import { useSession } from "next-auth/react";
import { useState, useEffect, useRef } from "react";
import { fetchMessages, fetchMessagesPage, fetchConversation, getWebSocketUrl, Message, Conversation, MessageAttachment, messagePreview } from "@/lib/chat";
import { ArrowLeft02Icon, ArrowTurnBackwardIcon, Cancel01Icon, PlayIcon, PlusSignIcon, SentIcon } from "hugeicons-react";
import SwipeToReply from "@/components/chat/SwipeToReply";
import OrderStepSheet, { hasStepDetails } from "@/components/chat/OrderStepSheet";
import AttachSheet from "@/components/chat/AttachSheet";
import MediaComposer from "@/components/chat/MediaComposer";
import MediaViewer from "@/components/chat/MediaViewer";
import {
    MAX_ITEMS_PER_SEND,
    formatDuration,
    prepareMedia,
    uploadChatMedia,
    type PickedMedia,
    type UploadedMedia,
} from "@/lib/chatMedia";
import Link from "next/link";
import Image from "next/image";
import MessagePushNotifications from "@/components/chat/MessagePushNotifications";
import ProductModal from "@/components/ProductModal";
import { fetchProductById, Product } from "@/lib/products";
import toast from "react-hot-toast";

const formatDividerDate = (dateStr: string) => {
    const d = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (d.toDateString() === today.toDateString()) {
        return "Today";
    } else if (d.toDateString() === yesterday.toDateString()) {
        return "Yesterday";
    } else {
        return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined });
    }
};

// Short labels for order steps shown in the chat. Problems are shown in red.
const ORDER_STATUS_LABELS: Record<string, { label: string; problem?: boolean }> = {
    pending_payment: { label: "Awaiting payment" },
    paid: { label: "Order placed" },
    shipped: { label: "Order on the way" },
    delivered: { label: "Delivery arrived" },
    released: { label: "Payment released" },
    disputed: { label: "Dispute raised", problem: true },
    refund_pending: { label: "Refund in progress", problem: true },
    refunded: { label: "Order refunded", problem: true },
    refund_failed: { label: "Refund failed", problem: true },
    expired: { label: "Order expired", problem: true },
};

const PROBLEM_STATUSES = new Set(
    Object.entries(ORDER_STATUS_LABELS)
        .filter(([, status]) => status.problem)
        .map(([key]) => key),
);

// The first message of an order chat, sent before any status change.
const ORDER_STARTED_LABEL: { label: string; problem?: boolean } = { label: "Awaiting confirmation" };

// A photo or video on its way: shown in the chat while it uploads.
interface PendingMedia {
    key: string;
    item: PickedMedia;
    progress: number;
    status: "uploading" | "sending" | "failed";
    error?: string;
    uploaded?: UploadedMedia;
    replyToId: number | null;
}

// Keeps photos and videos in their own shape, within a phone-sized box.
const mediaBoxStyle = (width?: number | null, height?: number | null) => {
    const ratio = width && height ? height / width : 0.75;
    return { width: 240, height: Math.round(Math.min(320, Math.max(150, 240 * ratio))) };
};

const formatMessageTime = (createdAt: string) =>
    new Date(createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function ChatRoomClient({ conversationId }: { conversationId: number }) {
    const { data: session, status: sessionStatus } = useSession();
    const [messages, setMessages] = useState<Message[]>([]);
    const [conversation, setConversation] = useState<Conversation | null>(null);
    const [openProduct, setOpenProduct] = useState<Product | null>(null);
    const [isOpeningProduct, setIsOpeningProduct] = useState(false);

    // Opens the product pop-up over the chat; closing it returns here.
    const showProduct = async (productId: number) => {
        setIsOpeningProduct(true);
        try {
            setOpenProduct(await fetchProductById(productId));
        } catch (error) {
            console.error("Could not load product:", error);
            toast.error("This product is no longer available.");
        } finally {
            setIsOpeningProduct(false);
        }
    };
    const [newMessage, setNewMessage] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [connectionError, setConnectionError] = useState("");
    const [isWsOpen, setIsWsOpen] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const messageRefs = useRef(new Map<number, HTMLDivElement>());
    const [replyingTo, setReplyingTo] = useState<Message | null>(null);
    const [highlightedId, setHighlightedId] = useState<number | null>(null);
    const [openStep, setOpenStep] = useState<{ step: string; createdAt: string } | null>(null);
    const [isAttachOpen, setIsAttachOpen] = useState(false);
    const [olderPageUrl, setOlderPageUrl] = useState<string | null>(null);
    const [isLoadingOlder, setIsLoadingOlder] = useState(false);
    const listRef = useRef<HTMLDivElement>(null);

    // Earlier messages go on top without the chat jumping: keep the same spot in view.
    const loadOlderMessages = async () => {
        if (!olderPageUrl || !accessToken || isLoadingOlder) return;
        setIsLoadingOlder(true);
        const list = listRef.current;
        const distanceFromBottom = list ? list.scrollHeight - list.scrollTop : 0;
        try {
            const page = await fetchMessagesPage(conversationId, accessToken, olderPageUrl);
            setOlderPageUrl(page.older);
            setMessages(prev => {
                const known = new Set(prev.map(m => m.id));
                return [...page.messages.filter(m => !known.has(m.id)), ...prev].sort(
                    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
                );
            });
            requestAnimationFrame(() => {
                if (list) list.scrollTop = list.scrollHeight - distanceFromBottom;
            });
        } catch {
            toast.error("Could not load earlier messages.");
        } finally {
            setIsLoadingOlder(false);
        }
    };
    const [picked, setPicked] = useState<PickedMedia[]>([]);
    const [pending, setPending] = useState<PendingMedia[]>([]);
    const [viewing, setViewing] = useState<{ attachment: MessageAttachment; caption: string; title: string } | null>(null);

    const startReply = (message: Message) => {
        setReplyingTo(message);
        inputRef.current?.focus();
    };

    // Tapping a quote scrolls to the original message and flashes it.
    const jumpToMessage = (id: number) => {
        const target = messageRefs.current.get(id);
        if (!target) {
            toast(olderPageUrl ? "That message is further up. Tap Earlier messages to see it." : "That message is no longer available.");
            return;
        }
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightedId(id);
        window.setTimeout(() => setHighlightedId((current) => (current === id ? null : current)), 1500);
    };
    const wsRef = useRef<WebSocket | null>(null);

    const user = session?.user;
    const accessToken = session?.access_token;
    const currentUsername =
        (user as { username?: string } | undefined)?.username || user?.name || "You";

    function scrollToBottom() {
        setTimeout(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);
    }

    useEffect(() => {
        if (sessionStatus === "loading") return;
        if (!accessToken) {
            setIsLoading(false);
            setConversation(null);
            setMessages([]);
            setLoadError("Sign in to view this conversation.");
            return;
        }

        let isActive = true;
        setIsLoading(true);
        setLoadError("");
        setConnectionError("");
        setIsWsOpen(false);

        Promise.all([
            fetchConversation(conversationId, accessToken),
            fetchMessagesPage(conversationId, accessToken)
        ]).then(([convData, page]) => {
            if (!isActive) return;
            const msgsData = page.messages;
            setOlderPageUrl(page.older);
            setConversation(convData);
            const sortedMsgs = [...msgsData].sort(
                (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
            );
            setMessages(sortedMsgs);
            setIsLoading(false);
            scrollToBottom();
        }).catch(err => {
            if (!isActive) return;
            console.error("Failed to load chat data", err);
            setLoadError("Could not load this conversation. Please try again.");
            setIsLoading(false);
        });

        let retryCount = 0;
        let retryTimer: ReturnType<typeof setTimeout> | null = null;
        let hasConnected = false;

        // Messages sent while the socket was down are fetched again on reconnect.
        const catchUpMessages = () => {
            fetchMessages(conversationId, accessToken).then((msgsData) => {
                if (!isActive) return;
                setMessages(prev => {
                    const known = new Set(prev.map(m => m.id));
                    const missing = msgsData.filter(m => !known.has(m.id));
                    if (missing.length === 0) return prev;
                    return [...prev, ...missing].sort(
                        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
                    );
                });
            }).catch(err => console.error("Failed to refresh chat messages", err));
        };

        const connect = () => {
            if (!isActive) return;
            const socket = new WebSocket(getWebSocketUrl(conversationId, accessToken));
            wsRef.current = socket;

            socket.onopen = () => {
                if (!isActive) return;
                if (hasConnected) catchUpMessages();
                hasConnected = true;
                retryCount = 0;
                setConnectionError("");
                setIsWsOpen(true);
            };
            socket.onmessage = (event) => {
                if (!isActive) return;
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === "message") {
                        if (typeof data.client_id === "string") {
                            setPending(prev => prev.filter(p => p.key !== data.client_id));
                        }
                        setMessages(prev => {
                            if (prev.some(m => m.id === data.id)) return prev;
                            return [...prev, data as Message];
                        });
                        scrollToBottom();
                    } else if (data.type === "error" && typeof data.client_id === "string" && data.client_id) {
                        // A photo or video was refused or not saved: keep it on screen to retry.
                        setPending(prev => prev.map(p => p.key === data.client_id
                            ? { ...p, status: "failed", error: data.message || "Not sent. Tap to retry." }
                            : p));
                    } else if (data.type === "error" && data.code === "locked") {
                        // The chat is frozen as evidence: say so and keep what they typed.
                        if (typeof data.body === "string") setNewMessage((current) => current || data.body);
                        setConversation((current) => (current ? { ...current, evidence_locked: true } : current));
                        toast.error("This chat is paused while BI reviews the reported issue.");
                    } else if (data.type === "error" && data.code === "not_saved") {
                        // The server could not save it: give the text back so nothing is lost.
                        if (typeof data.body === "string") setNewMessage((current) => current || data.body);
                        toast.error("Message not sent. Please try again.");
                    }
                } catch (err) {
                    console.error("Failed to parse WS message", err);
                }
            };
            socket.onclose = (event) => {
                if (!isActive || wsRef.current !== socket) return;
                setIsWsOpen(false);
                // 4000+ codes are refusals from the server (for example, no access); retrying will not help.
                if (event.code >= 4000) {
                    setConnectionError("Live messaging is unavailable for this conversation.");
                    return;
                }
                setConnectionError("Reconnecting...");
                const delay = Math.min(1000 * 2 ** retryCount, 15000);
                retryCount += 1;
                retryTimer = setTimeout(connect, delay);
            };
            socket.onerror = (error) => {
                console.error("Chat WebSocket connection failed", error);
            };
        };

        // Phones drop sockets in the background; reconnect as soon as the chat is visible again.
        const reconnectNow = () => {
            if (!isActive || document.visibilityState !== "visible") return;
            const socket = wsRef.current;
            if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return;
            if (retryTimer) clearTimeout(retryTimer);
            retryCount = 0;
            connect();
        };

        connect();
        document.addEventListener("visibilitychange", reconnectNow);
        window.addEventListener("online", reconnectNow);

        // Safety net: order updates also show up within 15 seconds even if the live link misses them.
        const pollTimer = setInterval(() => {
            if (document.visibilityState === "visible") catchUpMessages();
        }, 15000);

        return () => {
            isActive = false;
            clearInterval(pollTimer);
            if (retryTimer) clearTimeout(retryTimer);
            document.removeEventListener("visibilitychange", reconnectNow);
            window.removeEventListener("online", reconnectNow);
            const socket = wsRef.current;
            wsRef.current = null;
            socket?.close();
        };
    }, [accessToken, conversationId, sessionStatus]);

    const sendMessage = (body: string) => {
        const socket = wsRef.current;
        const trimmedBody = body.trim();
        if (!trimmedBody || !socket || socket.readyState !== 1) return;

        try {
            socket.send(JSON.stringify({ body: trimmedBody, reply_to: replyingTo?.id ?? null }));
            setNewMessage("");
            setReplyingTo(null);
        } catch (error) {
            console.error("Failed to send chat message", error);
            setConnectionError("Could not send your message. Please try again.");
        }
    };

    const pickFiles = async (files: File[]) => {
        setIsAttachOpen(false);
        if (files.length > MAX_ITEMS_PER_SEND) {
            toast.error(`You can send up to ${MAX_ITEMS_PER_SEND} at a time.`);
        }
        const ready: PickedMedia[] = [];
        for (const file of files.slice(0, MAX_ITEMS_PER_SEND)) {
            try {
                ready.push(await prepareMedia(file));
            } catch (error) {
                toast.error(error instanceof Error ? error.message : "That file cannot be sent.");
            }
        }
        if (ready.length > 0) setPicked(ready);
    };

    const updatePending = (key: string, change: Partial<PendingMedia>) =>
        setPending(prev => prev.map(p => (p.key === key ? { ...p, ...change } : p)));

    const deliverMedia = async (entry: PendingMedia) => {
        if (!accessToken) return;
        let uploaded = entry.uploaded;
        try {
            if (!uploaded) {
                updatePending(entry.key, { status: "uploading", progress: 0, error: undefined });
                uploaded = await uploadChatMedia(entry.item, conversationId, accessToken, (progress) =>
                    updatePending(entry.key, { progress }));
                updatePending(entry.key, { uploaded });
            }
            const socket = wsRef.current;
            if (!socket || socket.readyState !== 1) throw new Error("Not sent. Tap to retry.");
            updatePending(entry.key, { status: "sending", progress: 1 });
            socket.send(JSON.stringify({
                body: entry.item.caption.trim(),
                attachment: uploaded,
                reply_to: entry.replyToId,
                client_id: entry.key,
            }));
        } catch (error) {
            updatePending(entry.key, {
                status: "failed",
                error: error instanceof Error ? error.message : "Not sent. Tap to retry.",
            });
        }
    };

    const sendPicked = () => {
        const entries: PendingMedia[] = picked.map((item, index) => ({
            key: item.key,
            item,
            progress: 0,
            status: "uploading",
            // A reply applies to the first item only, like WhatsApp.
            replyToId: index === 0 ? replyingTo?.id ?? null : null,
        }));
        setPicked([]);
        setReplyingTo(null);
        setPending(prev => [...prev, ...entries]);
        scrollToBottom();
        // One at a time keeps the order and spares mobile data.
        void entries.reduce((chain, entry) => chain.then(() => deliverMedia(entry)), Promise.resolve());
    };

    const discardPending = (key: string) => {
        setPending(prev => {
            const entry = prev.find(p => p.key === key);
            if (entry) URL.revokeObjectURL(entry.item.previewUrl);
            return prev.filter(p => p.key !== key);
        });
    };

    const handleSendMessage = (e: React.FormEvent) => {
        e.preventDefault();
        sendMessage(newMessage);
    };

    if (isLoading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="w-8 h-8 border-4 border-primary-600/20 border-t-primary-600 rounded-full animate-spin"></div>
            </div>
        );
    }

    if (loadError) {
        return (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                <p role="alert" className="text-sm text-zinc-600">{loadError}</p>
                <Link
                    href={accessToken ? "/chat" : "/auth/login"}
                    className="text-sm font-semibold text-[#008000] underline"
                >
                    {accessToken ? "Back to messages" : "Sign in"}
                </Link>
            </div>
        );
    }

    const otherUser = conversation?.participants.find(p => p.username !== currentUsername) || conversation?.participants[0];
    const socketReady = isWsOpen && wsRef.current?.readyState === 1;
    const isLocked = Boolean(conversation?.evidence_locked);
    const isSendDisabled = !newMessage.trim() || !socketReady || isLocked;

    if (!conversation) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center h-full text-zinc-400 p-8 text-center">
                <p>Failed to load conversation.</p>
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 w-full flex-col bg-white text-zinc-900">
            <div className="mx-auto flex h-full min-h-0 w-full max-w-[420px] flex-col bg-white">
                <header className="flex h-12 shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-4">
                    <div className="flex items-center gap-3">
                        <Link href="/chat" className="text-zinc-700 transition-colors hover:text-zinc-900">
                            <ArrowLeft02Icon size={20} />
                        </Link>
                        <h3 className="truncate text-sm font-semibold text-zinc-900">
                            Messaging {otherUser?.username || "Vendor"}
                        </h3>
                    </div>
                    <MessagePushNotifications compact />
                </header>

                {conversation.order && (
                    <div className="flex shrink-0 justify-center bg-white py-2">
                        <button
                            type="button"
                            onClick={() => {
                                const status = conversation.order!.status;
                                // Use the time of the chat pill for this step, when there is one.
                                const stepMessage = [...messages].reverse().find((m) => m.metadata?.to_status === status);
                                setOpenStep({ step: status, createdAt: stepMessage?.created_at ?? conversation.updated_at });
                            }}
                            aria-label={`Order status: ${conversation.order.status.replace(/_/g, " ")}. Tap for details.`}
                            className={`rounded-full px-3 py-1 text-[13px] capitalize transition-transform active:scale-95 ${
                                PROBLEM_STATUSES.has(conversation.order.status)
                                    ? "bg-[#fdeeee] text-[#f06a6a]"
                                    : "bg-[#eef7ee] text-[#4caf50]"
                            }`}
                        >
                            {conversation.order.status.replace(/_/g, " ")}
                        </button>
                    </div>
                )}

                {conversation.product && (
                    <div className="shrink-0 border-b border-zinc-200 bg-white px-3 py-2">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                                <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded border border-zinc-200 bg-zinc-100">
                                    {conversation.product.image_url ? (
                                        <Image
                                            src={conversation.product.image_url}
                                            alt={conversation.product.name}
                                            fill
                                            sizes="32px"
                                            className="object-cover"
                                        />
                                    ) : (
                                        <div className="h-full w-full bg-zinc-200" />
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <p className="truncate text-xs font-medium text-zinc-900">{conversation.product.name}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => void showProduct(conversation.product!.id)}
                                disabled={isOpeningProduct}
                                className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-full border border-black bg-[#008000] px-5 text-sm font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5 disabled:opacity-60"
                            >
                                {isOpeningProduct ? "Opening..." : "Buy Now"}
                            </button>
                        </div>
                        <p className="mt-2 text-center text-[9px] leading-3 text-zinc-400">
                            This vendor typically replies within 30 mins.
                        </p>
                    </div>
                )}

                {openProduct && <ProductModal product={openProduct} onClose={() => setOpenProduct(null)} />}
                {isAttachOpen && <AttachSheet onPick={(files) => void pickFiles(files)} onClose={() => setIsAttachOpen(false)} />}
                {picked.length > 0 && (
                    <MediaComposer
                        items={picked}
                        onChange={setPicked}
                        onSend={sendPicked}
                        onClose={() => {
                            picked.forEach((item) => URL.revokeObjectURL(item.previewUrl));
                            setPicked([]);
                        }}
                    />
                )}
                {viewing && (
                    <MediaViewer
                        attachment={viewing.attachment}
                        caption={viewing.caption}
                        title={viewing.title}
                        onClose={() => setViewing(null)}
                    />
                )}
                {openStep && (
                    <OrderStepSheet
                        step={openStep.step}
                        createdAt={openStep.createdAt}
                        role={conversation.order?.role ?? "buyer"}
                        onClose={() => setOpenStep(null)}
                    />
                )}

                <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-white p-3">
                    {olderPageUrl && (
                        <div className="flex justify-center pb-2">
                            <button
                                type="button"
                                onClick={() => void loadOlderMessages()}
                                disabled={isLoadingOlder}
                                className="rounded-full border border-[#e2e2e2] bg-[#fafafa] px-4 py-1.5 text-[13px] font-medium text-[#555] disabled:opacity-60"
                            >
                                {isLoadingOlder ? "Loading..." : "Earlier messages"}
                            </button>
                        </div>
                    )}
                    {messages.map((msg, index) => {
                        const isSystem = msg.kind === "SYSTEM" || !msg.sender;
                        const isMe = msg.sender?.username === currentUsername;
                        const showDateDivider = index === 0 || new Date(messages[index - 1].created_at).toDateString() !== new Date(msg.created_at).toDateString();

                        return (
                            <div key={msg.id} className="space-y-2">
                                {showDateDivider && (
                                    <div className="flex justify-center py-1 text-[10px] font-medium text-zinc-500">
                                        {formatDividerDate(msg.created_at)}
                                    </div>
                                )}
                                {isSystem ? (() => {
                                    const status = msg.metadata?.to_status
                                        ? ORDER_STATUS_LABELS[msg.metadata.to_status]
                                        : msg.metadata?.order_id
                                        ? ORDER_STARTED_LABEL
                                        : undefined;
                                    const step = msg.metadata?.to_status ?? (msg.metadata?.order_id ? "started" : null);
                                    const canExplain = Boolean(step && hasStepDetails(step));
                                    const pillClass = `rounded-full px-3 py-1 text-center text-[13px] leading-snug ${
                                        status?.problem ? "bg-[#fdeeee] text-[#f06a6a]" : "bg-[#eef7ee] text-[#4caf50]"
                                    }`;
                                    return (
                                        <div className="flex flex-col items-center gap-1 py-1.5">
                                            {canExplain ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setOpenStep({ step: step!, createdAt: msg.created_at })}
                                                    className={`${pillClass} transition-transform active:scale-95`}
                                                >
                                                    {status?.label ?? msg.body}
                                                </button>
                                            ) : (
                                                <span className={pillClass}>{status?.label ?? msg.body}</span>
                                            )}
                                            <span className="text-[10px] font-medium text-zinc-400">
                                                {formatMessageTime(msg.created_at)}
                                            </span>
                                        </div>
                                    );
                                })() : (
                                <SwipeToReply onReply={() => startReply(msg)}>
                                <div
                                    ref={(node) => {
                                        if (node) messageRefs.current.set(msg.id, node);
                                        else messageRefs.current.delete(msg.id);
                                    }}
                                    className={`group flex items-center gap-1 rounded-2xl transition-colors duration-500 ${isMe ? 'flex-row-reverse' : ''} ${highlightedId === msg.id ? 'bg-[#008000]/10' : ''}`}
                                >
                                    <div className={`flex max-w-[80%] flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                                        <div
                                            className={`inline-block text-[15px] leading-snug ${
                                                msg.attachment ? 'rounded-[22px] p-1.5' : 'rounded-[28px] px-4 py-3'
                                            } ${
                                                isMe
                                                    ? 'bg-[#dfe6df] text-zinc-900 rounded-br-lg'
                                                    : 'bg-[#16a34a] text-white rounded-bl-lg'
                                            }`}
                                        >
                                            {msg.reply_to && (
                                                <button
                                                    type="button"
                                                    onClick={() => jumpToMessage(msg.reply_to!.id)}
                                                    className={`mb-2 block w-full min-w-[140px] overflow-hidden rounded-[14px] border-l-4 px-3 py-2 text-left ${
                                                        isMe ? 'border-[#008000] bg-black/5' : 'border-white bg-black/15'
                                                    }`}
                                                >
                                                    <span className={`block text-[12px] font-semibold ${isMe ? 'text-[#008000]' : 'text-white'}`}>
                                                        {msg.reply_to.sender_username === currentUsername ? "You" : msg.reply_to.sender_username || "BI Marketplace"}
                                                    </span>
                                                    <span className="flex items-start gap-2">
                                                        <span className={`line-clamp-2 min-w-0 flex-1 text-[13px] ${isMe ? 'text-zinc-600' : 'text-white/85'}`}>
                                                            {msg.reply_to.attachment_type
                                                                ? `${msg.reply_to.attachment_type === "video" ? "🎥 Video" : "📷 Photo"}${msg.reply_to.body ? `: ${msg.reply_to.body}` : ""}`
                                                                : msg.reply_to.body}
                                                        </span>
                                                        {msg.reply_to.thumbnail_url && (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img src={msg.reply_to.thumbnail_url} alt="" className="h-9 w-9 shrink-0 rounded-[6px] object-cover" />
                                                        )}
                                                    </span>
                                                </button>
                                            )}
                                            {msg.attachment && (
                                                <button
                                                    type="button"
                                                    onClick={() => setViewing({
                                                        attachment: msg.attachment!,
                                                        caption: msg.body,
                                                        title: isMe ? "You" : msg.sender?.username || "Photo",
                                                    })}
                                                    className="relative block overflow-hidden rounded-[16px] bg-black/10"
                                                    style={mediaBoxStyle(msg.attachment.width, msg.attachment.height)}
                                                    aria-label={msg.attachment.type === "video" ? "Play video" : "Open photo"}
                                                >
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={msg.attachment.thumbnail_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                                                    {msg.attachment.type === "video" && (
                                                        <>
                                                            <span className="absolute inset-0 flex items-center justify-center">
                                                                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white">
                                                                    <PlayIcon size={22} />
                                                                </span>
                                                            </span>
                                                            {msg.attachment.duration ? (
                                                                <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">
                                                                    {formatDuration(msg.attachment.duration)}
                                                                </span>
                                                            ) : null}
                                                        </>
                                                    )}
                                                </button>
                                            )}
                                            {msg.body && (
                                                <span className={`block whitespace-pre-wrap break-words ${msg.attachment ? 'max-w-[240px] px-2.5 pb-1.5 pt-2' : ''}`}>{msg.body}</span>
                                            )}
                                        </div>
                                        <div className={`mt-1 text-[10px] font-medium text-zinc-500 ${isMe ? 'text-right' : 'text-left'}`}>
                                            {formatMessageTime(msg.created_at)}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => startReply(msg)}
                                        aria-label="Reply"
                                        className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 md:group-hover:flex"
                                    >
                                        <ArrowTurnBackwardIcon size={16} strokeWidth={1.8} />
                                    </button>
                                </div>
                                </SwipeToReply>
                                )}
                            </div>
                        );
                    })}
                    {pending.map((entry) => (
                        <div key={entry.key} className="flex justify-end py-1">
                            <div className="max-w-[80%] rounded-[22px] rounded-br-lg bg-[#dfe6df] p-1.5 text-[15px] leading-snug text-zinc-900">
                                <div className="relative overflow-hidden rounded-[16px] bg-black/10" style={{ width: 240, height: 240 }}>
                                    {entry.item.type === "image" ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={entry.item.previewUrl} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        <video src={entry.item.previewUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                                    )}
                                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/35 text-white">
                                        {entry.status === "failed" ? (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => void deliverMedia(entry)}
                                                    className="rounded-full border border-white bg-black/40 px-4 py-2 text-[13px] font-semibold"
                                                >
                                                    Retry
                                                </button>
                                                <span className="px-3 text-center text-[12px]">{entry.error}</span>
                                                <button type="button" onClick={() => discardPending(entry.key)} className="text-[12px] underline">
                                                    Remove
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <span
                                                    className="h-12 w-12 rounded-full"
                                                    style={{
                                                        background: `conic-gradient(#ffffff ${Math.round(entry.progress * 360)}deg, rgba(255,255,255,0.25) 0deg)`,
                                                        WebkitMask: "radial-gradient(circle, transparent 17px, #000 18px)",
                                                        mask: "radial-gradient(circle, transparent 17px, #000 18px)",
                                                    }}
                                                    aria-hidden="true"
                                                />
                                                <span className="text-[12px] font-medium">
                                                    {entry.status === "sending" ? "Sending..." : `Uploading ${Math.round(entry.progress * 100)}%`}
                                                </span>
                                            </>
                                        )}
                                    </span>
                                </div>
                                {entry.item.caption.trim() && (
                                    <span className="block max-w-[240px] whitespace-pre-wrap break-words px-2.5 pb-1.5 pt-2">{entry.item.caption.trim()}</span>
                                )}
                            </div>
                        </div>
                    ))}
                    <div ref={messagesEndRef} />
                </div>

                <div className="relative shrink-0 border-t border-zinc-200 bg-white px-3 pb-[calc(env(safe-area-inset-bottom)_+_12px)] pt-2">

                    {messages.length === 0 && (
                        <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">
                            {[
                                "Is this still available?",
                                "What is your best price?",
                                "Can you deliver?",
                            ].map((reply) => (
                                <button
                                    key={reply}
                                    type="button"
                                    disabled={!socketReady}
                                    onClick={() => sendMessage(reply)}
                                    className="shrink-0 rounded-[28px] bg-[#f0f7f0] px-4 py-3 text-[15px] leading-snug text-zinc-600 disabled:opacity-50"
                                >
                                    {reply}
                                </button>
                            ))}
                        </div>
                    )}
                    {connectionError && (
                        <p role="status" className="mb-2 text-center text-[10px] text-amber-700">
                            {connectionError}
                        </p>
                    )}

                    {isLocked && (
                        <p role="status" className="mb-2 rounded-[18px] bg-[#fdeeee] px-4 py-2.5 text-center text-[13px] leading-snug text-[#c24a4a]">
                            This chat is paused while BI reviews the reported issue. It reopens once the review is done.
                        </p>
                    )}
                    {replyingTo && (
                        <div className="mb-2 flex items-center gap-2 rounded-[18px] border border-[#e2e2e2] bg-[#fafafa] py-2 pl-2 pr-1">
                            <div className="min-w-0 flex-1 border-l-4 border-[#008000] pl-3">
                                <p className="text-[12px] font-semibold text-[#008000]">
                                    {replyingTo.sender?.username === currentUsername ? "Replying to yourself" : `Replying to ${replyingTo.sender?.username || "message"}`}
                                </p>
                                <p className="truncate text-[13px] text-[#555]">{messagePreview(replyingTo)}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setReplyingTo(null)}
                                aria-label="Cancel reply"
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#777] hover:bg-zinc-200"
                            >
                                <Cancel01Icon size={16} strokeWidth={1.8} />
                            </button>
                        </div>
                    )}
                    <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setIsAttachOpen(true)}
                            disabled={!socketReady || isLocked}
                            aria-label="Send a photo or video"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e2e2] bg-white text-black transition-colors active:bg-zinc-100 disabled:opacity-50"
                        >
                            <PlusSignIcon size={20} strokeWidth={1.8} />
                        </button>
                        <div className="flex h-11 min-w-0 flex-1 items-center rounded-full border border-[#e2e2e2] bg-[#fafafa] px-4 focus-within:border-[#008000]">
                            <input
                                ref={inputRef}
                                value={newMessage}
                                onChange={(e) => setNewMessage(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Escape' && replyingTo) {
                                        setReplyingTo(null);
                                        return;
                                    }
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSendMessage(e);
                                    }
                                }}
                                placeholder={isLocked ? "Chat paused during review" : "Enter a message"}
                                disabled={isLocked}
                                className="w-full border-0 bg-transparent text-[16px] text-zinc-900 outline-none placeholder:text-zinc-400"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={isSendDisabled}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#008000] text-white transition-colors hover:bg-[#006000] disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label="Send message"
                        >
                            <SentIcon size={16} />
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
