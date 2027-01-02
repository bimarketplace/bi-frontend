import axios from 'axios';
import { sanitizeMoneyValue } from './money';

const getApiUrl = () => process.env.NEXT_PUBLIC_API_URL || 'https://bi-backend-1tf6.onrender.com';

export interface Product {
    id: number;
    seller: {
        id: number;
        username: string;
        email?: string;
        whatsapp_number?: string;
        bio?: string;
        avatar?: string | null;
        avatar_url?: string | null;
        first_name?: string;
        last_name?: string;
        state_details?: { id: number; name: string };
        lga_details?: { id: number; name: string };
        is_verified?: boolean;
    };
    name: string;
    price: string;
    description: string;
    product_type?: string;
    category?: {
        id: number;
        name: string;
    } | null;
    image_url?: string;
    vote_score?: number;
    share_count?: number;
    comments?: any[];
    whatsapp_link?: string;
    /** Units left to sell. null or missing means the seller doesn't track stock. */
    stock_quantity?: number | null;
}

export interface PaginatedProductsResponse {
    count: number;
    next: string | null;
    previous: string | null;
    results: Product[];
}

export interface ProductCreateData {
    name: string;
    price: string;
    description: string;
    product_type?: string;
    image?: File | null;
    category?: string | number | null;
    /** Digits only, or "" for no limit. */
    stock_quantity?: string;
}

export const fetchProductsPage = async (url?: string, params?: Record<string, string | number>): Promise<PaginatedProductsResponse> => {
    let endpoint: string;
    
    if (url) {
        const apiUrl = new URL(getApiUrl());
        const pageUrl = new URL(url, apiUrl);
        if (pageUrl.hostname === apiUrl.hostname) {
            pageUrl.protocol = apiUrl.protocol;
        }
        endpoint = pageUrl.toString();
    } else {
        const searchParams = new URLSearchParams();
        if (params) {
            Object.entries(params).forEach(([key, value]) => {
                if (value !== undefined && value !== null) {
                    searchParams.append(key, value.toString());
                }
            });
        }
        const queryString = searchParams.toString();
        endpoint = `${getApiUrl()}/api/products/${queryString ? `?${queryString}` : ''}`;
    }

    console.log(`[Fetch] Fetching from: ${endpoint}`);

    const maxAttempts = 2;
    let lastError: unknown;

    for (let i = 0; i < maxAttempts; i++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        try {
            const response = await fetch(endpoint, {
                // Pages using this are rebuilt in the background at most every 30s,
                // so opening the app never waits for the product list.
                next: { revalidate: 30 },
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            
            if (!response.ok) {
                console.error(`[Fetch Error] Status: ${response.status} for ${endpoint}`);
                throw new Error(`Failed to fetch products: ${response.status}`);
            }
            
            const payload = await response.json();
            return processPayload(payload);
        } catch (err: any) {
            clearTimeout(timeoutId);
            lastError = err;
            const errorMessage = err.message || String(err);
            const errorCause = err.cause ? ` (Cause: ${err.cause})` : '';
            console.warn(`[Fetch Attempt ${i + 1} Failed] ${errorMessage}${errorCause} for ${endpoint}`);
            
            if (i < maxAttempts - 1) {
                await new Promise(resolve => setTimeout(resolve, 750));
            }
        }
    }

    console.error(`[Fetch Exception] Failed after ${maxAttempts} attempts: ${lastError} for ${endpoint}`);
    throw lastError instanceof Error ? lastError : new Error(`Failed to fetch products from ${endpoint}`);
};

// Extracted payload processing to keep fetchProductsPage clean
const processPayload = (payload: any): PaginatedProductsResponse => {

    if (Array.isArray(payload)) {
        return {
            count: payload.length,
            next: null,
            previous: null,
            results: payload,
        };
    }

    if (Array.isArray((payload as any).results)) {
        return {
            count: (payload as any).count ?? (payload as any).results.length,
            next: (payload as any).next ?? null,
            previous: (payload as any).previous ?? null,
            results: (payload as any).results,
        };
    }

    if (Array.isArray((payload as any).data)) {
        return {
            count: (payload as any).count ?? (payload as any).data.length,
            next: (payload as any).next ?? null,
            previous: (payload as any).previous ?? null,
            results: (payload as any).data,
        };
    }

    if (Array.isArray((payload as any).products)) {
        return {
            count: (payload as any).count ?? (payload as any).products.length,
            next: (payload as any).next ?? null,
            previous: (payload as any).previous ?? null,
            results: (payload as any).products,
        };
    }

    console.warn('Unexpected products payload format:', payload);
    return {
        count: 0,
        next: null,
        previous: null,
        results: [],
    };
};

export const fetchProducts = async (): Promise<Product[]> => {
    const page = await fetchProductsPage();
    return page.results;
};

export const createProduct = async (data: ProductCreateData, token: string) => {
    const formData = new FormData();
    formData.append('name', data.name);
    formData.append('price', sanitizeMoneyValue(data.price));
    formData.append('description', data.description);
    if (data.product_type) formData.append('product_type', data.product_type);
    if (data.image) formData.append('image', data.image);
    if (data.category) formData.append('category_id', data.category.toString());
    if (data.stock_quantity !== undefined) formData.append('stock_quantity', data.stock_quantity);

    const response = await axios.post(`${getApiUrl()}/api/products/`, formData, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
        },
    });
    return response.data;
};

export const deleteProduct = async (id: number, token: string) => {
    const response = await axios.delete(`${getApiUrl()}/api/products/${id}/`, {
        headers: {
            'Authorization': `Bearer ${token}`,
        },
    });
    return response.data;
};

export const updateProduct = async (id: number, data: Partial<ProductCreateData>, token: string) => {
    const formData = new FormData();
    if (data.name) formData.append('name', data.name);
    if (data.price) formData.append('price', sanitizeMoneyValue(data.price));
    if (data.description) formData.append('description', data.description);
    if (data.product_type) formData.append('product_type', data.product_type);
    if (data.image) formData.append('image', data.image);
    if (data.category) formData.append('category_id', data.category.toString());
    // An empty string clears the stock count, so the product has no limit.
    if (data.stock_quantity !== undefined) formData.append('stock_quantity', data.stock_quantity);

    const response = await axios.patch(`${getApiUrl()}/api/products/${id}/`, formData, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'multipart/form-data',
        },
    });
    return response.data;
};

export const fetchProductById = async (id: number, token?: string) => {
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
    const response = await axios.get(`${getApiUrl()}/api/products/${id}/`, { headers });
    return response.data;
};

export const addComment = async (productId: number, text: string, token: string) => {
    const response = await axios.post(`${getApiUrl()}/api/products/${productId}/comment/`, { text }, {
        headers: {
            'Authorization': `Bearer ${token}`,
        },
    });
    return response.data;
};

export const castVote = async (productId: number, value: number, token: string) => {
    const response = await axios.post(`${getApiUrl()}/api/products/${productId}/vote/`, { value }, {
        headers: {
            'Authorization': `Bearer ${token}`,
        },
    });
    return response.data;
};

export const shareProduct = async (productId: number) => {
    const response = await axios.post(`${getApiUrl()}/api/products/${productId}/share/`, {});
    return response.data;
};

export interface FlashSale {
    id: number;
    product: Product;
    discount_price: string;
    start_time: string;
    end_time: string;
    active: boolean;
    is_currently_active: boolean;
}

export const fetchActiveFlashSales = async (): Promise<FlashSale[]> => {
    try {
        const response = await fetch(`${getApiUrl()}/api/flash-sales/?active_only=true`, {
            next: { revalidate: 30 }
        });
        if (!response.ok) {
            throw new Error(`Failed to fetch flash sales: ${response.status}`);
        }
        const payload = await response.json();
        
        // Handle paginated or direct array payload
        if (Array.isArray(payload)) {
            return payload;
        }
        if (payload && Array.isArray(payload.results)) {
            return payload.results;
        }
        if (payload && Array.isArray(payload.data)) {
            return payload.data;
        }
        return [];
    } catch (error) {
        console.error("fetchActiveFlashSales error:", error);
        return [];
    }
};
