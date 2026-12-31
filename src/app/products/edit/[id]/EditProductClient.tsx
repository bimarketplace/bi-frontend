"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import { fetchProductById, Product, updateProduct } from "@/lib/products";
import { apiErrorMessage } from "@/lib/apiError";
import ProductFormSheet, { ProductFormValues } from "@/components/forms/ProductFormSheet";

export default function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const { data: session } = useSession();
    const router = useRouter();
    const [product, setProduct] = useState<Product | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        // Only the product's seller can save changes; the backend enforces that.
        fetchProductById(parseInt(id))
            .then(setProduct)
            .catch((error) => {
                console.error("Fetch error:", error);
                toast.error("Product not found");
                router.push("/profile/listings");
            });
    }, [id, router]);

    const handleSubmit = async (values: ProductFormValues) => {
        const token = (session as { access_token?: string } | null)?.access_token;
        if (!token) {
            toast.error("You must be logged in");
            return;
        }
        setIsLoading(true);
        try {
            await updateProduct(parseInt(id), values, token);
            toast.success("Product updated successfully!");
            router.push("/profile/listings");
            router.refresh();
        } catch (error) {
            console.error("Update error:", error);
            toast.error(apiErrorMessage(error, "Failed to update product"));
        } finally {
            setIsLoading(false);
        }
    };

    if (!product) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-white">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-zinc-200 border-t-[#008000]" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-white sm:bg-[#fafafa]">
            <ProductFormSheet
                variant="page"
                title="Edit Product"
                submitText="Save Changes"
                isLoading={isLoading}
                onSubmit={handleSubmit}
                onClose={() => router.push("/profile/listings")}
                initialData={{
                    name: product.name,
                    price: product.price,
                    description: product.description,
                    product_type: product.product_type || "physical",
                    category: product.category?.id || "",
                    stock_quantity: product.stock_quantity == null ? "" : String(product.stock_quantity),
                    image_url: product.image_url,
                }}
            />
        </div>
    );
}
