"use client";

import { signOut, useSession } from "next-auth/react";
import { useState, useEffect } from "react";
import { fetchProductsPage, Product } from "@/lib/products";
import Link from "next/link";
import Image from "next/image";
import {
  Settings01Icon,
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
import ProfileSettingsModal from "@/components/ProfileSettingsModal";

export default function ProfilePage() {
  const { data: session } = useSession();
  const [products, setProducts] = useState<Product[]>([]);

  // Profile settings states
  const [isModalOpen, setIsModalOpen] = useState(false);
  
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


  const refreshData = async () => {
    if (!session?.access_token) return;
    try {
      const username = (session.user as any).username || session.user?.name;
      const [productsData, profile] = await Promise.all([
        fetchProductsPage(undefined, { seller__username: username }),
        fetchUserProfile((session as any).access_token),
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
    }
  };

  useEffect(() => {
    if (session) refreshData();
  }, [session]);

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
        <Link href="/profile/listings" className={menuRowClass}>
          <Store01Icon size={23} strokeWidth={1.7} />
          <span>{products.length > 0 ? `My Listings (${products.length})` : "Become a Vendor"}</span>
        </Link>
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
                <Link
                    href="/profile/listings"
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-[#008000] text-white px-5 py-2.5 rounded-xl text-[14px] font-bold hover:bg-zinc-800 transition-all shadow-sm cursor-pointer"
                >
                    <Store01Icon size={18} />
                    {products.length > 0 ? `My Listings (${products.length})` : "Start Selling"}
                </Link>
            </div>
          </div>

          <p className="text-sm font-medium text-gray-600 mb-8 max-w-3xl leading-relaxed">
            {profileData.bio || `Welcome to ${storeName}'s store. Manage your listings and profile settings here.`}
          </p>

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