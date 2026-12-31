"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import { ArrowLeft02Icon, Delete02Icon, PencilEdit01Icon, PlusSignIcon, Store01Icon } from "hugeicons-react";
import { deleteProduct, fetchProductsPage, Product } from "@/lib/products";
import { fetchUserProfile } from "@/lib/auth";
import CreateProductModal from "@/components/CreateProductModal";
import ProductModal from "@/components/ProductModal";
import ProfileSettingsModal from "@/components/ProfileSettingsModal";

type SellerProfile = {
  whatsapp_number: string;
  bio: string;
  first_name: string;
  last_name: string;
  state: number | null;
  lga: number | null;
};

const EMPTY_PROFILE: SellerProfile = {
  whatsapp_number: "",
  bio: "",
  first_name: "",
  last_name: "",
  state: null,
  lga: null,
};

const describeStock = (stock: number | null | undefined) => {
  if (typeof stock !== "number") return null;
  if (stock === 0) return { text: "Out of stock", isProblem: true };
  return { text: `${stock} in stock`, isProblem: false };
};

export default function ListingsClient() {
  const { data: session, status } = useSession();
  const token = (session as { access_token?: string } | null)?.access_token;
  const username = (session?.user as { username?: string } | undefined)?.username || session?.user?.name || "";

  const [products, setProducts] = useState<Product[]>([]);
  const [profile, setProfile] = useState<SellerProfile>(EMPTY_PROFILE);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [openProduct, setOpenProduct] = useState<Product | null>(null);

  const loadListings = useCallback(async () => {
    if (!token || !username) return;
    try {
      const [firstPage, sellerProfile] = await Promise.all([
        fetchProductsPage(undefined, { seller__username: username }),
        fetchUserProfile(token),
      ]);
      // Load every page of the seller's listings, not just the first.
      const all = [...firstPage.results];
      let next = firstPage.next;
      for (let page = 0; next && page < 20; page += 1) {
        const more = await fetchProductsPage(next);
        all.push(...more.results);
        next = more.next;
      }
      setProducts(all.filter((product) => product.seller?.username === username));
      setProfile({
        whatsapp_number: sellerProfile.whatsapp_number || "",
        bio: sellerProfile.bio || "",
        first_name: sellerProfile.first_name || "",
        last_name: sellerProfile.last_name || "",
        state: sellerProfile.state ?? null,
        lga: sellerProfile.lga ?? null,
      });
    } catch (error) {
      console.error("Failed to load listings:", error);
      toast.error("Could not load your listings. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [token, username]);

  useEffect(() => {
    // Data loading sets state once the requests finish, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (token) void loadListings();
  }, [token, loadListings]);

  // The backend refuses a listing until the seller has a bio, state and LGA.
  const openCreateProduct = async () => {
    let current = profile;
    const isComplete = (p: SellerProfile) => Boolean(p.bio && p.state && p.lga);
    if (!isComplete(current) && token) {
      try {
        const fresh = await fetchUserProfile(token);
        current = { ...current, bio: fresh.bio || "", state: fresh.state ?? null, lga: fresh.lga ?? null };
        setProfile(current);
      } catch (error) {
        console.error("Profile check failed:", error);
      }
    }
    if (!isComplete(current)) {
      const missing = [
        !current.bio && "a short bio",
        !current.state && "your state",
        !current.lga && "your LGA",
      ].filter(Boolean) as string[];
      const list = missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}` : missing[0];
      toast.error(`Add ${list} in Settings before listing a product.`);
      setIsSettingsOpen(true);
      return;
    }
    setIsCreateOpen(true);
  };

  const handleDelete = async (product: Product) => {
    if (!token || !window.confirm(`Delete "${product.name}"? Buyers will no longer see it.`)) return;
    try {
      await deleteProduct(product.id, token);
      setProducts((current) => current.filter((item) => item.id !== product.id));
      toast.success("Product deleted");
    } catch (error) {
      console.error("Delete error:", error);
      toast.error("Failed to delete product");
    }
  };

  if (status !== "loading" && !session) {
    return (
      <section className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-white px-5 text-center">
        <p className="text-[15px] text-[#777]">Sign in to see your listings.</p>
        <Link
          href={`/auth/login?callbackUrl=${encodeURIComponent("/profile/listings")}`}
          className="flex h-[48px] items-center rounded-full border border-black bg-[#008000] px-6 text-[14px] font-semibold text-white shadow-[0_3px_0_#000]"
        >
          Sign in
        </Link>
      </section>
    );
  }

  return (
    <section className="min-h-screen bg-white pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-20 md:pt-24">
      <div className="mx-auto w-full max-w-3xl">
        <header className="flex h-[60px] items-center justify-between gap-3 border-b border-[#dedede] px-5 md:h-auto md:border-b-0 md:pb-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/profile" aria-label="Back to profile" className="text-black">
              <ArrowLeft02Icon size={18} strokeWidth={1.8} />
            </Link>
            <h1 className="truncate text-[20px] font-semibold text-black md:text-[26px]">
              My Listings{!isLoading && products.length > 0 && ` (${products.length})`}
            </h1>
          </div>
          {!isLoading && products.length > 0 && (
            <button
              type="button"
              onClick={() => void openCreateProduct()}
              className="hidden h-[34px] shrink-0 items-center md:flex gap-1 rounded-full border border-black bg-[#008000] pl-2.5 pr-3.5 text-[13px] font-semibold text-white shadow-[0_2px_0_#000] transition-transform active:translate-y-0.5"
            >
              <PlusSignIcon size={15} strokeWidth={2.2} />
              Add Product
            </button>
          )}
        </header>

        {!isLoading && products.length > 0 && (
          <div
            className="fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-white via-white/90 to-transparent px-5 pt-6 md:hidden"
            style={{ paddingBottom: "calc(16px + env(safe-area-inset-bottom))" }}
          >
            <button
              type="button"
              onClick={() => void openCreateProduct()}
              className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full border border-black bg-[#008000] text-[14px] font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
            >
              <PlusSignIcon size={18} strokeWidth={2.2} />
              Add Product
            </button>
          </div>
        )}

        {isLoading ? (
          <ul className="divide-y divide-[#eeeeee] px-5" aria-label="Loading listings">
            {Array.from({ length: 4 }).map((_, index) => (
              <li key={index} className="flex animate-pulse items-center gap-3 py-4">
                <div className="h-16 w-16 shrink-0 rounded-[14px] bg-[#f2f2f2]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 rounded-full bg-[#f2f2f2]" />
                  <div className="h-3 w-1/3 rounded-full bg-[#f2f2f2]" />
                </div>
              </li>
            ))}
          </ul>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center px-8 py-20 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#eef7ee] text-[#008000]">
              <Store01Icon size={28} strokeWidth={1.7} />
            </span>
            <h2 className="mt-5 text-[18px] font-semibold text-black">No listings yet</h2>
            <p className="mt-2 max-w-[280px] text-[14px] leading-5 text-[#777]">
              List your first product and buyers can find it in search and categories.
            </p>
            <button
              type="button"
              onClick={() => void openCreateProduct()}
              className="mt-6 flex h-[52px] items-center gap-2 rounded-full border border-black bg-[#008000] px-7 text-[14px] font-semibold text-white shadow-[0_3px_0_#000] transition-transform active:translate-y-0.5"
            >
              <PlusSignIcon size={18} strokeWidth={2.2} />
              List a Product
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[#eeeeee] px-5">
            {products.map((product) => {
              const stock = describeStock(product.stock_quantity);
              return (
                <li key={product.id} className="flex items-center gap-3 py-4">
                  <button
                    type="button"
                    onClick={() => setOpenProduct(product)}
                    aria-label={`Open ${product.name}`}
                    className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[14px] bg-[#f5f5f5]"
                  >
                    <Image
                      src={product.image_url || "/assets/images/placeholder.png"}
                      alt={product.name}
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  </button>
                  <button type="button" onClick={() => setOpenProduct(product)} className="min-w-0 flex-1 text-left">
                    <p className="truncate text-[15px] font-medium text-[#111]">{product.name}</p>
                    <p className="mt-1 text-[14px] text-[#444]">₦{parseFloat(product.price).toLocaleString()}</p>
                    {stock && (
                      <p className={`mt-0.5 text-[12px] ${stock.isProblem ? "font-medium text-[#f06a6a]" : "text-[#888]"}`}>
                        {stock.text}
                      </p>
                    )}
                  </button>
                  <Link
                    href={`/products/edit/${product.id}`}
                    aria-label={`Edit ${product.name}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e2e2e2] bg-[#fafafa] text-[#111]"
                  >
                    <PencilEdit01Icon size={17} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleDelete(product)}
                    aria-label={`Delete ${product.name}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e2e2e2] bg-[#fafafa] text-[#999] hover:border-[#f5c2c2] hover:text-[#f06a6a]"
                  >
                    <Delete02Icon size={17} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {openProduct && <ProductModal product={openProduct} onClose={() => setOpenProduct(null)} />}
      {isCreateOpen && (
        <CreateProductModal onClose={() => setIsCreateOpen(false)} onSuccess={() => void loadListings()} />
      )}
      {isSettingsOpen && (
        <ProfileSettingsModal
          initialData={profile}
          onClose={() => setIsSettingsOpen(false)}
          onSuccess={() => void loadListings()}
        />
      )}
    </section>
  );
}
