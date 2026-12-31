"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowDown01Icon, ArrowLeft02Icon, Cancel01Icon, ImageAdd01Icon, PackageIcon } from "hugeicons-react";
import { Category, fetchCategories } from "@/lib/categories";
import { formatMoneyInput } from "@/lib/money";

export interface ProductFormValues {
  name: string;
  price: string;
  description: string;
  product_type: string;
  image: File | null;
  category: string | number;
  /** Digits only, or "" for no limit. */
  stock_quantity: string;
}

interface ProductFormSheetProps {
  title: string;
  submitText: string;
  isLoading: boolean;
  onSubmit: (values: ProductFormValues) => void | Promise<void>;
  onClose: () => void;
  initialData?: Partial<Omit<ProductFormValues, "image">> & { image_url?: string | null };
  /** "sheet" slides over the current screen; "page" fills a route of its own. */
  variant?: "sheet" | "page";
}

// Same field look as Settings and checkout.
const inputClass =
  "w-full rounded-full border border-[#e2e2e2] bg-[#fafafa] px-[15px] py-[13px] text-[14px] font-normal text-[#444] outline-none placeholder:text-[#b0b0b0] focus:border-[#008000] disabled:opacity-50";
const labelClass = "mb-2 block text-[14px] font-medium text-[#111]";
const RequiredMark = () => <span className="ml-0.5 text-[#008000]" aria-hidden="true">*</span>;
const OptionalMark = () => <span className="ml-1 text-[12px] font-normal text-[#9a9a9a]">(Optional)</span>;

export default function ProductFormSheet({
  title,
  submitText,
  isLoading,
  onSubmit,
  onClose,
  initialData,
  variant = "sheet",
}: ProductFormSheetProps) {
  const isSheet = variant === "sheet";
  const [isOpen, setIsOpen] = useState(!isSheet);
  const [categories, setCategories] = useState<Category[]>([]);
  const [imagePreview, setImagePreview] = useState<string | null>(initialData?.image_url || null);
  const [values, setValues] = useState<ProductFormValues>({
    name: initialData?.name || "",
    price: formatMoneyInput(initialData?.price || ""),
    description: initialData?.description || "",
    product_type: initialData?.product_type || "physical",
    image: null,
    category: initialData?.category || "",
    stock_quantity: initialData?.stock_quantity || "",
  });

  useEffect(() => {
    if (!isSheet) return;
    const timer = setTimeout(() => setIsOpen(true), 10);
    return () => clearTimeout(timer);
  }, [isSheet]);

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch((error) => console.error("Failed to load categories:", error));
  }, []);

  const close = () => {
    if (!isSheet) return onClose();
    setIsOpen(false);
    setTimeout(onClose, 300);
  };

  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    set("image", file);
    const reader = new FileReader();
    reader.onloadend = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await onSubmit(values);
  };

  const panel = (
    <div
      role="dialog"
      aria-modal={isSheet}
      aria-labelledby="product-form-title"
      className={
        isSheet
          ? `relative flex h-[100dvh] w-full flex-col bg-white pt-[env(safe-area-inset-top)] shadow-2xl transition-transform duration-300 ease-out sm:h-full sm:w-[400px] sm:pt-0 ${isOpen ? "translate-y-0 sm:translate-x-0" : "translate-y-full sm:translate-x-full"}`
          : "mx-auto flex min-h-[100dvh] w-full max-w-[480px] flex-col bg-white pt-[env(safe-area-inset-top)] sm:my-24 sm:min-h-0 sm:rounded-[28px] sm:border sm:border-[#e5e5e5] sm:pt-0"
      }
    >
      <header className="flex h-[60px] shrink-0 items-center justify-between gap-3 border-b border-[#e5e5e5] px-5 sm:h-auto sm:border-b-0 sm:p-6">
        <div className="flex items-center gap-3">
          <button type="button" onClick={close} aria-label="Back" className="text-black sm:hidden">
            <ArrowLeft02Icon size={18} strokeWidth={1.8} />
          </button>
          <PackageIcon className="hidden text-[#008000] sm:block" size={24} />
          <h2 id="product-form-title" className="text-[20px] font-semibold text-black">{title}</h2>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="hidden rounded-full p-2 text-black transition-colors hover:bg-zinc-100 sm:block"
        >
          <Cancel01Icon size={22} />
        </button>
      </header>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-5 pb-6 pt-5 sm:px-6 sm:pt-0">
          <section className="border-b border-[#ededed] pb-6">
            <h3 className="text-[18px] font-semibold text-[#111]">Photo</h3>
            <label className="group relative mt-4 block aspect-video cursor-pointer overflow-hidden rounded-[28px] border border-dashed border-[#d6d6d6] bg-[#fafafa] transition-colors hover:border-[#008000]">
              {imagePreview ? (
                <>
                  <Image src={imagePreview} alt="Product photo preview" fill className="object-cover" unoptimized />
                  <span className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[12px] font-medium text-[#111]">
                    <ImageAdd01Icon size={14} />
                    Change photo
                  </span>
                </>
              ) : (
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#9a9a9a]">
                  <ImageAdd01Icon size={26} />
                  <span className="text-[13px]">Tap to add a photo</span>
                </span>
              )}
              <input type="file" accept="image/*" className="sr-only" onChange={handleImageChange} />
            </label>
          </section>

          <section className="border-b border-[#ededed] py-6">
            <h3 className="text-[18px] font-semibold text-[#111]">Product Details</h3>
            <p className="mt-1 text-[12px] text-[#9a9a9a]">Fields marked * are required.</p>

            <div className="mt-4">
              <label htmlFor="product-name" className={labelClass}>Product name<RequiredMark /></label>
              <input
                id="product-name"
                required
                placeholder="Name of your item"
                value={values.name}
                onChange={(event) => set("name", event.target.value)}
                className={inputClass}
              />
            </div>

            <div className="mt-4 flex gap-3">
              <div className="min-w-0 flex-1">
                <label htmlFor="product-category" className={labelClass}>Category<RequiredMark /></label>
                <div className="relative">
                  <select
                    id="product-category"
                    required
                    value={values.category}
                    onChange={(event) => set("category", event.target.value)}
                    className={`${inputClass} appearance-none pr-10`}
                  >
                    <option value="">Select</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                  <ArrowDown01Icon size={16} className="pointer-events-none absolute right-[15px] top-1/2 -translate-y-1/2 text-[#777]" />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <label htmlFor="product-type" className={labelClass}>Type</label>
                <div className="relative">
                  <select
                    id="product-type"
                    value={values.product_type}
                    onChange={(event) => set("product_type", event.target.value)}
                    className={`${inputClass} appearance-none pr-10`}
                  >
                    <option value="physical">Physical</option>
                    <option value="service">Service</option>
                  </select>
                  <ArrowDown01Icon size={16} className="pointer-events-none absolute right-[15px] top-1/2 -translate-y-1/2 text-[#777]" />
                </div>
              </div>
            </div>

            <div className="mt-4 flex gap-3">
              <div className="min-w-0 flex-1">
                <label htmlFor="product-price" className={labelClass}>Price (₦)<RequiredMark /></label>
                <input
                  id="product-price"
                  required
                  inputMode="decimal"
                  placeholder="0.00"
                  value={values.price}
                  onChange={(event) => set("price", formatMoneyInput(event.target.value))}
                  className={inputClass}
                />
              </div>
              <div className="min-w-0 flex-1">
                <label htmlFor="product-stock" className={labelClass}>In stock<OptionalMark /></label>
                <input
                  id="product-stock"
                  inputMode="numeric"
                  placeholder="Unlimited"
                  value={values.stock_quantity}
                  onChange={(event) => set("stock_quantity", event.target.value.replace(/\D/g, ""))}
                  className={inputClass}
                />
              </div>
            </div>
            <p className="mt-2 px-[15px] text-[12px] text-[#9a9a9a]">
              Buyers can&apos;t order more than the stock. It goes down by itself with each sale.
            </p>
          </section>

          <section className="pt-6">
            <label htmlFor="product-description" className="text-[18px] font-semibold text-[#111]">
              Description<RequiredMark />
            </label>
            <textarea
              id="product-description"
              required
              rows={5}
              placeholder="Tell buyers about your item: condition, size, colour..."
              value={values.description}
              onChange={(event) => set("description", event.target.value)}
              className={`${inputClass.replace("rounded-full", "rounded-[28px]")} mt-4 resize-none`}
            />
          </section>
        </div>

        <div className="shrink-0 border-t border-[#ededed] px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-6">
          <button
            type="submit"
            disabled={isLoading}
            className="flex h-[52px] w-full items-center justify-center rounded-full border border-black bg-[#008000] px-4 text-[14px] font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5 disabled:opacity-50"
          >
            {isLoading ? "Saving..." : submitText}
          </button>
        </div>
      </form>
    </div>
  );

  if (!isSheet) return panel;

  return (
    <div className="fixed inset-0 z-[120] flex items-end overflow-hidden sm:items-stretch sm:justify-end">
      <div
        className={`absolute inset-0 bg-[#008000]/5 backdrop-blur-sm transition-opacity duration-300 ${isOpen ? "opacity-100" : "opacity-0"}`}
        onClick={close}
      />
      {panel}
    </div>
  );
}
