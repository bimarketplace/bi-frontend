"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import { createProduct } from "@/lib/products";
import { fetchUserProfile } from "@/lib/auth";
import { apiErrorMessage } from "@/lib/apiError";
import ProductFormSheet, { ProductFormValues } from "@/components/forms/ProductFormSheet";

export default function CreateProductPage() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const [isLoading, setIsLoading] = useState(false);
    const [isProfileChecked, setIsProfileChecked] = useState(false);
    const token = (session as { access_token?: string } | null)?.access_token;

    useEffect(() => {
        if (status === "loading") return;
        if (!token) {
            router.push(`/auth/login?callbackUrl=${encodeURIComponent("/products/new")}`);
            return;
        }
        fetchUserProfile(token)
            .then((profile) => {
                if (!profile.bio || !profile.state || !profile.lga) {
                    toast.error("Add a short bio, your state and LGA in Settings before listing a product.");
                    router.push("/profile");
                    return;
                }
                setIsProfileChecked(true);
            })
            .catch((error) => {
                console.error("Profile check error:", error);
                setIsProfileChecked(true);
            });
    }, [status, token, router]);

    const handleSubmit = async (values: ProductFormValues) => {
        if (!token) {
            toast.error("Please sign in to list a product");
            return;
        }
        setIsLoading(true);
        try {
            await createProduct(values, token);
            toast.success("Product listed successfully!");
            router.push("/profile/listings");
            router.refresh();
        } catch (error) {
            console.error("Creation error:", error);
            toast.error(apiErrorMessage(error, "Failed to list product"));
        } finally {
            setIsLoading(false);
        }
    };

    if (!isProfileChecked) {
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
                title="List a Product"
                submitText="List Product"
                isLoading={isLoading}
                onSubmit={handleSubmit}
                onClose={() => router.push("/profile/listings")}
            />
        </div>
    );
}
