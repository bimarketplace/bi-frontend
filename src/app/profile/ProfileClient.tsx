"use client";

import { signOut, useSession } from "next-auth/react";
import { useState, useEffect } from "react";
import { fetchProductsPage, deleteProduct, Product } from "@/lib/products";
import Link from "next/link";
import Image from "next/image";
import {
  PlusSignIcon,
  PencilEdit01Icon,
  Delete02Icon,
  Settings01Icon,
  Search02Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  CheckmarkBadge01Icon,
  Logout01Icon,
  Wallet01Icon,
  Note01Icon,
  Store01Icon,
  HeadphonesIcon,
  ArrowRight01Icon
} from "hugeicons-react";
import { toast } from "react-hot-toast";
import { fetchUserProfile } from "@/lib/auth";
import { Container } from "@/components/layout/Container";
import { Avatar } from "@/components/layout/Navbar";
import CreateProductModal from "@/components/CreateProductModal";
import ProfileSettingsModal from "@/components/ProfileSettingsModal";

// Simple Alert icon component
const AlertIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
      <path d="M12 8V12M12 16H12.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );

const EmptyState = ({ onAdd }: { onAdd: () => void }) => (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <div className="bg-gray-100 rounded-full p-6 mb-4">
        <AlertIcon />
      </div>
      <h3 className="text-lg font-semibold text-gray-700 mb-2">No products yet</h3>
      <p className="text-sm text-gray-500 mb-8">Start your marketplace journey by creating your first product.</p>
      <button
        onClick={onAdd}
        className="flex items-center gap-2 bg-[#008000] text-white px-8 py-3.5 rounded-[12px] font-bold hover:bg-zinc-800 transition-all hover:scale-[1.02]"
      >
        <PlusSignIcon size={20} />
        Add First Product
      </button>
    </div>
  );

export default function ProfilePage() {
  const { data: session } = useSession();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Profile settings states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  
  // Control the "Contact Admin" info modal
  const [isVerificationModalOpen, setIsVerificationModalOpen] = useState(false);
  
  // Verification tracker state
  const [isVerified, setIsVerified] = useState(false);

  const [profileData, setProfileData] = useState({
    whatsapp_number: '',
    bio: '',
    first_name: '',
    last_name: '',
    state: null as number | null,
    lga: null as number | null,
  });

  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [categoriesState, setCategoriesState] = useState<any[]>([]);

  const refreshData = async () => {
    if (!session?.access_token) return;
    setLoading(true);
    try {
      const username = (session.user as any).username || session.user?.name;
      const fetchCategories = await import("@/lib/categories").then(m => m.fetchCategories);
      
      const [productsData, profile, categoriesData] = await Promise.all([
        fetchProductsPage(undefined, { seller__username: username }),
        fetchUserProfile((session as any).access_token),
        fetchCategories()
      ]);

      // Load every page of the seller's listings, not just the first.
      const allProducts = [...productsData.results];
      let nextPage = productsData.next;
      for (let page = 0; nextPage && page < 20; page += 1) {
        const more = await fetchProductsPage(nextPage);
        allProducts.push(...more.results);
        nextPage = more.next;
      }

      const myProducts = allProducts.filter((p: any) =>
        p.seller?.username === (session.user as any).username ||
        p.seller?.username === session.user?.name
      );
      
      setProducts(myProducts);
      setCategoriesState(categoriesData);
      
      // Check the profile object, fallback to checking your own products' seller data
      const verifiedStatus = profile.is_verified || profile.user?.is_verified || myProducts[0]?.seller?.is_verified || false;
      setIsVerified(verifiedStatus);

      setProfileData({
        whatsapp_number: profile.whatsapp_number || '',
        bio: profile.bio || '',
        first_name: profile.first_name || '',
        last_name: profile.last_name || '',
        state: profile.state ?? null,
        lga: profile.lga ?? null,
      });
    } catch (error) {
      console.error("Failed to fetch profile data:", error);
      toast.error("Failed to load profile data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session) refreshData();
  }, [session]);

  // The backend refuses a listing until WhatsApp, bio, state and LGA are all set.
  const openCreateProduct = async () => {
    let profile: any = profileData;
    // WhatsApp is optional: buyers reach sellers through the in-app chat.
    const isComplete = (p: any) => Boolean(p.bio && p.state && p.lga);
    // The profile may have just been saved; check the server before sending the seller back to Settings.
    if (!isComplete(profile) && session?.access_token) {
      try {
        const fresh = await fetchUserProfile((session as any).access_token);
        profile = {
          whatsapp_number: fresh.whatsapp_number || '',
          bio: fresh.bio || '',
          state: fresh.state ?? null,
          lga: fresh.lga ?? null,
        };
        setProfileData((current) => ({ ...current, ...profile }));
      } catch (error) {
        console.error("Could not refresh profile before listing:", error);
      }
    }
    if (!isComplete(profile)) {
      const missing = [
        !profile.bio && "a short bio",
        !profile.state && "your state",
        !profile.lga && "your LGA",
      ].filter(Boolean) as string[];
      const list = missing.length > 1
        ? `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`
        : missing[0];
      toast.error(`Add ${list} in Settings before listing a product.`);
      setIsModalOpen(true);
      return;
    }
    setIsCreateModalOpen(true);
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Are you sure you want to delete this product?")) return;

    try {
      await deleteProduct(id, (session as any).access_token);
      setProducts(products.filter(p => p.id !== id));
      toast.success("Product deleted successfully");
    } catch (error) {
      console.error("Delete error:", error);
      toast.error("Failed to delete product");
    }
  };

  const filteredProducts = products.filter((product) => {
    const lowerSearch = search.toLowerCase();
    const matchesSearch = product.name?.toLowerCase().includes(lowerSearch) ||
      product.description?.toLowerCase().includes(lowerSearch);
    const matchesCategory = selectedCategoryId === null || product.category?.id === selectedCategoryId;
    return matchesSearch && matchesCategory;
  });

  if (!session) {
    return (
      <>
        <section className="flex min-h-[100dvh] flex-col bg-white pb-[calc(64px+env(safe-area-inset-bottom))] md:hidden">
          <header className="flex h-[60px] shrink-0 items-center justify-center border-b border-[#dedede] text-[20px] font-semibold text-black">
            Profile
          </header>
          <div className="flex flex-1 items-center justify-center px-5 text-center text-[15px] leading-5 text-[#bdbdbd]">
            <p>
              Nothing to see here.
              <br />
              Click{" "}
              <Link href="/auth/signup" className="text-[#008000] underline">
                here
              </Link>{" "}
              to create an account.
            </p>
          </div>
        </section>
        <div className="hidden min-h-screen items-center justify-center bg-zinc-50 px-4 md:flex">
          <div className="text-center">
            <h1 className="mb-4 text-4xl font-black italic tracking-tighter">BIMARKETPLACE</h1>
            <p className="mb-8 text-zinc-500">Please sign in to view your profile</p>
            <Link href="/auth/account-type" className="rounded-[12px] bg-[#008000] px-8 py-3 font-bold text-white">
              Sign In
            </Link>
          </div>
        </div>
      </>
    );
  }

  const storeName = (session.user as any).username || session.user?.name || "User Profile";
  const displayName = [
    profileData.first_name,
    profileData.last_name
  ].filter(Boolean).join(" ") || session.user?.name || storeName;
  const supportUrl = "https://wa.me/2349124848282?text=Hello%20BIMARKETPLACE%20Customer%20Service%2C%20I%20need%20assistance.";
  const menuRowClass = "mx-8 flex h-20 items-center gap-4 border-b border-[#eeeeee] text-[16px] font-medium text-black";

  return (
    <>
    <section className="min-h-screen bg-white pb-[calc(64px+env(safe-area-inset-bottom))] md:hidden">
      <header className="flex h-[60px] items-center justify-center border-b border-[#dedede] text-[20px] font-semibold text-black">
        Profile
      </header>

      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="flex h-[76px] w-full items-center gap-3 border-b border-[#dedede] px-5 text-left"
      >
        {session.user?.image ? (
          <Image
            src={session.user.image}
            alt=""
            width={44}
            height={44}
            className="h-11 w-11 rounded-full object-cover"
            unoptimized
          />
        ) : (
          <Avatar name={displayName} size="md" variant="light" className="h-11 w-11 text-base" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold leading-5 text-black">{displayName}</span>
          <span className="block truncate text-[14px] leading-5 text-[#777777]">{session.user?.email}</span>
        </span>
        <ArrowRight01Icon size={22} strokeWidth={1.7} className="shrink-0 text-black" />
      </button>

      <nav aria-label="Profile menu">
        <Link href="/wallet" className={menuRowClass}>
          <Wallet01Icon size={23} strokeWidth={1.7} />
          <span>My Wallet</span>
        </Link>
        <Link href="/orders" className={menuRowClass}>
          <Note01Icon size={23} strokeWidth={1.7} />
          <span>My Orders</span>
        </Link>
        <button type="button" onClick={openCreateProduct} className={`${menuRowClass} w-[calc(100%-4rem)] text-left`}>
          <Store01Icon size={23} strokeWidth={1.7} />
          <span>{products.length > 0 ? "Add a Product" : "Become a Vendor"}</span>
        </button>
        {!isVerified && products.length > 0 && (
          <button
            type="button"
            onClick={() => setIsVerificationModalOpen(true)}
            className={`${menuRowClass} w-[calc(100%-4rem)] text-left`}
          >
            <CheckmarkBadge01Icon size={23} strokeWidth={1.7} />
            <span>Get Verified</span>
          </button>
        )}
        <button type="button" onClick={() => setIsModalOpen(true)} className={`${menuRowClass} w-[calc(100%-4rem)] text-left`}>
          <Settings01Icon size={23} strokeWidth={1.7} />
          <span>Settings</span>
        </button>
        <a href={supportUrl} target="_blank" rel="noreferrer" className={menuRowClass}>
          <HeadphonesIcon size={23} strokeWidth={1.7} />
          <span>Help Center &amp; Support</span>
        </a>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/auth/login" })}
          className={`${menuRowClass} w-[calc(100%-4rem)] text-left text-[#ff2424]`}
        >
          <Logout01Icon size={23} strokeWidth={1.7} />
          <span>Log Out</span>
        </button>
      </nav>

      {(loading || products.length > 0) && (
        <section aria-labelledby="mobile-listings-title" className="px-8 pt-8">
          <div className="flex items-center justify-between">
            <h2 id="mobile-listings-title" className="text-[16px] font-semibold text-black">
              My Listings{!loading && ` (${products.length})`}
            </h2>
            <button
              type="button"
              onClick={openCreateProduct}
              className="flex h-[32px] shrink-0 items-center gap-1 rounded-full border border-black bg-[#008000] pl-2.5 pr-3.5 text-[13px] font-semibold text-white shadow-[0_2px_0_#000] transition-transform active:translate-y-0.5"
            >
              <PlusSignIcon size={15} strokeWidth={2.2} />
              Add Product
            </button>
          </div>
          {loading ? (
            <p className="py-8 text-center text-[13px] text-[#b8b8b8]">Loading your listings...</p>
          ) : (
            <ul className="mt-2 divide-y divide-[#eeeeee]">
              {products.map((product) => (
                <li key={product.id} className="flex items-center gap-3 py-4">
                  <Link href={`/products/${product.id}`} className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-[#f5f5f5]">
                    <Image
                      src={product.image_url || "/assets/images/placeholder.png"}
                      alt={product.name}
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-[#111]">{product.name}</p>
                    <p className="mt-1 text-[13px] text-[#777]">₦{parseFloat(product.price).toLocaleString()}</p>
                  </div>
                  <Link
                    href={`/products/edit/${product.id}`}
                    aria-label={`Edit ${product.name}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-100 bg-gray-50 text-gray-900"
                  >
                    <PencilEdit01Icon size={16} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(product.id)}
                    aria-label={`Delete ${product.name}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-100 bg-gray-50 text-gray-400 hover:bg-red-50 hover:text-red-500"
                  >
                    <Delete02Icon size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </section>

    <div className="hidden w-full bg-white pt-25 pb-20 min-h-screen md:block">
      <Container>
        <div className="w-full">
          {/* Seller profile */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar 
                  name={storeName.charAt(0).toUpperCase()} 
                  size="lg"
                  variant="light"
                  className="ring-1 ring-gray-100 rounded-xxl"
                />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-lg font-bold text-gray-900 uppercase tracking-tight">
                    {storeName}
                  </span>
                  
                  {isVerified ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008000] bg-emerald-50 rounded-full px-2.5 py-0.5 uppercase tracking-wider shrink-0">
                      <CheckmarkBadge01Icon 
                        className="w-3.5 h-3.5 shrink-0 animate-in fade-in zoom-in duration-200" 
                      />
                      Verified
                    </span>
                  ) : (
                    <button 
                      onClick={() => setIsVerificationModalOpen(true)}
                      className="text-[11px] font-bold text-gray-500 border border-gray-300 rounded-full px-2.5 py-0.5 hover:bg-gray-50 transition cursor-pointer uppercase tracking-wider shrink-0"
                    >
                      Get Verified
                    </button>
                  )}
                </div>
                {(profileData.first_name || profileData.last_name) && (
                  <span className="text-sm font-medium text-gray-500">
                    {`${profileData.first_name} ${profileData.last_name}`.trim()}
                  </span>
                )}
                <p className="text-sm font-medium text-gray-400">
                    {products.length} Products listed
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                <button
                    onClick={() => setIsModalOpen(true)}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white border border-gray-200 px-5 py-2.5 rounded-xl text-gray-700 text-[14px] font-bold hover:bg-gray-50 transition-all cursor-pointer"
                >
                    <Settings01Icon size={18} />
                    Settings
                </button>
                <button
                    onClick={() => signOut({ callbackUrl: "/auth/login" })}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white border border-red-200 px-5 py-2.5 rounded-xl text-red-600 text-[14px] font-bold hover:bg-red-50 transition-all cursor-pointer"
                >
                    <Logout01Icon size={18} />
                    Sign Out
                </button>
                <button
                    onClick={openCreateProduct}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-[#008000] text-white px-5 py-2.5 rounded-xl text-[14px] font-bold hover:bg-zinc-800 transition-all shadow-sm cursor-pointer"
                >
                    <PlusSignIcon size={18} />
                    Add Product
                </button>
            </div>
          </div>

          <p className="text-sm font-medium text-gray-600 mb-8 max-w-3xl leading-relaxed">
            {profileData.bio || `Welcome to ${storeName}'s store. Manage your listings and profile settings below.`}
          </p>

          {/* Search Bar Container */}
          <div className="flex items-center w-full max-w-2xl bg-white rounded-lg sm:rounded-xl p-1 shadow-2xl transition-all h-[52px] sm:h-[58px] overflow-hidden border border-gray-100">
            <input
              type="text"
              placeholder="Search in your store..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 px-4 text-zinc-800 placeholder:text-zinc-400 focus:outline-none font-medium bg-transparent text-[14px] sm:text-base h-full"
            />
            <div className="text-black px-5 h-full flex items-center justify-center shrink-0">
              <Search02Icon size={20} />
            </div>
          </div>
        </div>

        {/* Categories Bar */}
        <div className="w-full mt-8 mb-5">
          <div className="flex justify-end items-end mb-6">
            <div className="hidden sm:flex gap-2">
              <button 
                onClick={() => {
                  const el = document.getElementById('categories-scroll');
                  if (el) el.scrollBy({ left: -300, behavior: 'smooth' });
                }}
                className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-400 hover:text-gray-900 hover:border-gray-900 transition-all cursor-pointer"
              >
                <ArrowLeft02Icon size={20} />
              </button>
              <button
                onClick={() => {
                  const el = document.getElementById('categories-scroll');
                  if (el) el.scrollBy({ left: 300, behavior: 'smooth' });
                }}
                className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center text-gray-400 hover:text-gray-900 hover:border-gray-900 transition-all cursor-pointer"
              >
                <ArrowRight02Icon size={20} />
              </button>
            </div>
          </div>

          <div
            id="categories-scroll"
            className="flex gap-4 overflow-x-auto pb-4 no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 scroll-smooth"
          >
            <button
              onClick={() => setSelectedCategoryId(null)}
              className={`flex-none w-fit py-2 px-4 rounded-full border transition-all duration-300 flex items-center gap-3 text-left group cursor-pointer
                ${selectedCategoryId === null
                  ? "text-white bg-[#008000] shadow-[0_4px_15px_rgba(0,128,0,0.1)]"
                  : "bg-white border-gray-200 hover:border-gray-300 hover:shadow-sm"
                }`}
            >
              <span className={`text-[12px] font-medium transition-colors ${selectedCategoryId === null ? "text-white" : "text-gray-700"}`}>
                All Products
              </span>
            </button>

            {categoriesState.map((category) => (
              <button
                key={category.id}
                onClick={() => setSelectedCategoryId(category.id)}
                className={`flex-none w-fit py-2 px-4 rounded-full border transition-all duration-300 flex items-center gap-3 text-left group cursor-pointer
                  ${selectedCategoryId === category.id
                    ? "text-white bg-[#008000] shadow-[0_4px_15px_rgba(0,128,0,0.1)]"
                    : "bg-white border-gray-200 hover:border-gray-300 hover:shadow-sm"
                  }`}
              >
                <span className={`text-[12px] font-medium transition-colors ${selectedCategoryId === category.id ? "text-white" : "text-gray-700"}`}>
                  {category.name}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="w-full mt-5">
          {loading ? (
            <div className="grid gap-6 justify-items-center grid-cols-2 lg:grid-cols-4 w-full">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="w-full rounded-[12px] bg-white border border-gray-200/40 shadow-sm p-4 animate-pulse">
                  <div className="h-28 bg-gray-200 rounded-md mb-4" />
                  <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
                  <div className="h-4 bg-gray-200 rounded w-1/2 mb-4" />
                  <div className="h-8 bg-gray-200 rounded" />
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <EmptyState onAdd={openCreateProduct} />
          ) : (
            <div className="grid gap-6 justify-items-center transition-all duration-300 grid-cols-2 lg:grid-cols-4 w-full">
                {filteredProducts.map((product) => (
                  <div
                    key={product.id}
                    className="group relative w-full bg-white rounded-xl overflow-hidden border border-gray-100 hover:border-gray-200 hover:shadow-xl transition-all duration-300 flex flex-col h-full"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden bg-gray-100">
                        <Image
                            src={product.image_url || "/assets/images/placeholder.png"}
                            alt={product.name}
                            fill
                            className="object-cover transition-transform duration-500 group-hover:scale-105"
                            unoptimized
                        />
                         <div className="absolute top-2 right-2 bg-white/95 backdrop-blur-sm px-2 py-1 rounded-lg font-bold text-[12px] shadow-sm border border-gray-100">
                            ₦{parseFloat(product.price).toLocaleString()}
                        </div>
                    </div>

                    <div className="flex-1 p-3 flex flex-col gap-2">
                        <h3 className="text-[14px] font-medium text-gray-900 line-clamp-2 leading-snug">
                            {product.name}
                        </h3>
                        
                        <div className="mt-auto pt-2 flex flex-col gap-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-bold text-gray-900 truncate max-w-[120px]">
                                        {storeName}
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <Link
                                    href={`/products/edit/${product.id}`}
                                    className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-gray-50 text-gray-900 rounded-lg text-[12px] font-bold hover:bg-gray-100 transition-colors border border-gray-100"
                                >
                                    <PencilEdit01Icon size={14} />
                                    Edit
                                </Link>
                                <button
                                    onClick={() => handleDelete(product.id)}
                                    className="w-9 h-9 flex items-center justify-center bg-gray-50 text-gray-400 rounded-lg hover:bg-red-50 hover:text-red-500 transition-all border border-gray-100 cursor-pointer"
                                >
                                    <Delete02Icon size={16} />
                                </button>
                            </div>
                        </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </Container>
    </div>

      {/* Profile Settings Modal */}
      {isModalOpen && (
        <ProfileSettingsModal 
            initialData={profileData} 
            onClose={() => setIsModalOpen(false)} 
            onSuccess={refreshData}
        />
      )}
      {/* Create Product Modal */}
      {isCreateModalOpen && (
        <CreateProductModal 
            onClose={() => setIsCreateModalOpen(false)} 
            onSuccess={refreshData}
        />
      )}

      {isVerificationModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl relative animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-lg font-bold text-gray-900 mb-2">Get Verified Badge</h3>
            <p className="text-sm text-gray-600 mb-6">
              To maintain absolute safety on BI Marketplace, account verifications are managed directly by human personnel. Contact Administration to get verified after proper scrutinization.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setIsVerificationModalOpen(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium rounded-lg transition cursor-pointer"
              >
                Close
              </button>
              <a
                href={`https://wa.me/2349124848282?text=${encodeURIComponent(`Hello BIMARKETPLACE, I would like to verify my vendor account (${storeName}).`)}`}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition text-center cursor-pointer"
              >
                Contact Admin
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}