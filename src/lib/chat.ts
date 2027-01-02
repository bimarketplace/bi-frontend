import axios from 'axios';

const getApiUrl = () => (process.env.NEXT_PUBLIC_API_URL || 'https://bi-backend-1tf6.onrender.com').replace(/\/+$/, '');

const getListResponse = <T,>(data: unknown): T[] => {
    if (Array.isArray(data)) return data as T[];
    if (typeof data === 'object' && data !== null && 'results' in data && Array.isArray(data.results)) {
        return data.results as T[];
    }
    throw new Error('Chat API returned an invalid list response.');
};

export interface User {
    id: number;
    username: string;
    avatar_url?: string;
    email?: string;
}

export interface ProductSummary {
    id: number;
    name: string;
    image_url?: string;
}

export interface Message {
    id: number;
    sender: User | null;
    body: string;
    is_read: boolean;
    kind: "USER" | "SYSTEM" | "EVIDENCE" | "DECISION";
    created_at: string;
    /** Order status changes carry `to_status`, used to show a short label. */
    metadata?: { order_id?: string; from_status?: string; to_status?: string } | null;
    /** The message this one replies to, as a short copy for the quote box. */
    reply_to?: QuotedMessage | null;
    /** A photo or short video; `body` is then its caption. */
    attachment?: MessageAttachment | null;
    /** Only on the sender's copy of a live message: matches its "sending" placeholder. */
    client_id?: string;
}

export interface MessageAttachment {
    type: "image" | "video";
    url: string;
    thumbnail_url: string;
    width?: number | null;
    height?: number | null;
    duration?: number | null;
}

/** How a message reads in one line: "📷 Photo", "🎥 Video: caption", or the text. */
export const messagePreview = (message: Pick<Message, "body" | "attachment">) => {
    if (!message.attachment) return message.body;
    const label = message.attachment.type === "video" ? "🎥 Video" : "📷 Photo";
    return message.body ? `${label}: ${message.body}` : label;
};

export interface QuotedMessage {
    id: number;
    body: string;
    kind: Message["kind"];
    sender_username: string | null;
    attachment_type?: "image" | "video" | null;
    thumbnail_url?: string | null;
}

export interface Conversation {
    id: number;
    participants: User[];
    /** True while a reported issue is reviewed: nobody can send messages. */
    evidence_locked?: boolean;
    product?: ProductSummary;
    order?: {
        id: string;
        status: string;
        amount_kobo: number;
        /** Whether the viewer is the buyer or the seller on this order. */
        role?: "buyer" | "seller";
    } | null;
    last_message?: Message;
    unread_count: number;
    updated_at: string;
}

export const fetchConversations = async (token: string): Promise<Conversation[]> => {
    const response = await axios.get(`${getApiUrl()}/api/conversations/`, {
        headers: {
            'Authorization': `Bearer ${token}`
        }
    });
    return getListResponse<Conversation>(response.data);
};

export const fetchConversation = async (id: number, token: string): Promise<Conversation> => {
    const response = await axios.get(`${getApiUrl()}/api/conversations/${id}/`, {
        headers: {
            'Authorization': `Bearer ${token}`
        }
    });
    return response.data;
};

/**
 * One page of a chat, newest messages first. `older` is the link to the page
 * before it, or null at the start of the chat.
 */
export const fetchMessagesPage = async (
    conversationId: number,
    token: string,
    pageUrl?: string | null,
): Promise<{ messages: Message[]; older: string | null }> => {
    const url = pageUrl || `${getApiUrl()}/api/conversations/${conversationId}/messages/`;
    const response = await axios.get(url, {
        headers: {
            'Authorization': `Bearer ${token}`
        }
    });
    const data = response.data;
    const older = typeof data === 'object' && data !== null && 'next' in data && typeof data.next === 'string'
        ? data.next
        : null;
    return { messages: getListResponse<Message>(data), older };
};

/** The newest page of a chat. */
export const fetchMessages = async (conversationId: number, token: string): Promise<Message[]> =>
    (await fetchMessagesPage(conversationId, token)).messages;

export const startConversation = async (sellerId: number, productId: number | null, token: string): Promise<Conversation> => {
    const data: { seller_id: number; product_id?: number } = { seller_id: sellerId };
    if (productId !== null) {
        data.product_id = productId;
    }

    const response = await axios.post(`${getApiUrl()}/api/conversations/start/`, data, {
        headers: {
            'Authorization': `Bearer ${token}`
        }
    });
    return response.data;
};

export const getWebSocketUrl = (conversationId: number, token?: string) => {
    const apiUrl = getApiUrl();
    let wsBase = apiUrl.replace(/^http/, 'ws');
    
    // ensure trailing slash
    if (!wsBase.endsWith('/')) {
        wsBase += '/';
    }
    
    if (token) {
        return `${wsBase}ws/chat/${conversationId}/?token=${token}`;
    }
    return `${wsBase}ws/chat/${conversationId}/`;
};
