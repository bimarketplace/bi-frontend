"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import { createProduct } from "@/lib/products";
import { apiErrorMessage } from "@/lib/apiError";
import ProductFormSheet, { ProductFormValues } from "./forms/ProductFormSheet";

interface CreateProductModalProps {
  onClose: () => void;
  onSuccess?: () => void;
}

const CreateProductModal = ({ onClose, onSuccess }: CreateProductModalProps) => {
  const { data: session } = useSession();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (values: ProductFormValues) => {
    const token = (session as { access_token?: string } | null)?.access_token;
    if (!token) {
      toast.error("Please sign in to list a product");
      return;
    }

    setIsLoading(true);
    try {
      await createProduct(values, token);
      toast.success("Product listed successfully!");
      onSuccess?.();
      onClose();
      router.refresh();
    } catch (error) {
      console.error("List error:", error);
      toast.error(apiErrorMessage(error, "Failed to list product"));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ProductFormSheet
      title="List a Product"
      submitText="List Product"
      isLoading={isLoading}
      onSubmit={handleSubmit}
      onClose={onClose}
    />
  );
};

export default CreateProductModal;
