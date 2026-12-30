"use client";
import Image from "next/image";
import Link from "next/link";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { FavouriteIcon, StarIcon, ThumbsUpIcon, ThumbsDownIcon, Message01Icon, Search02Icon, GridIcon, ArrowRight01Icon, Location01Icon, ArrowDown01Icon, UserCircleIcon, CheckmarkBadge01Icon } from "hugeicons-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Avatar } from "@/components/layout/Navbar";
import { Category } from "@/lib/categories";
import { fetchProductsPage, Product as ProductType } from "@/lib/products";
import { fetchStates, fetchLGAs, State, LGA } from "@/lib/locations";
import toast from "react-hot-toast";
import ProductModal from "./ProductModal";
import { Container } from './layout/Container';

// Simple Alert icon component
const AlertIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
    <path d="M12 8V12M12 16H12.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

// Empty state component
const EmptyState = ({
  message = "No products available",
  onClearFilters,
}: {
  message?: string;
  onClearFilters?: () => void;
}) => (
  <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
    <div className="bg-gray-100 rounded-full p-6 mb-4">
      <AlertIcon />
    </div>
    <h3 className="text-lg font-semibold text-gray-700 mb-2">{message}</h3>
    {onClearFilters ? (
      <>
        <p className="text-sm text-gray-500">Try another search, or see everything on the marketplace.</p>
        <button
          type="button"
          onClick={onClearFilters}
          className="mt-4 rounded-full border border-black bg-white px-5 py-2 text-sm font-semibold text-zinc-950 shadow-[0_2px_0_#000] transition-transform active:translate-y-0.5"
        >
          Show all products
        </button>
      </>
    ) : (
      <p className="text-sm text-gray-500">Check back later for new products</p>
    )}
  </div>
);

// Product card component
interface ProductCardProps {
  product: ProductType;
  onSelect: (product: ProductType) => void;
}

const ProductCard = ({ product, onSelect }: ProductCardProps) => {
  const sellerName = product.seller?.username || "Seller";

  return (
    <div
      onClick={() => onSelect(product)}
      className="group relative w-full bg-white rounded-xl overflow-hidden border border-transparent hover:border-gray-200 hover:shadow-xl transition-all duration-300 flex flex-col h-full cursor-pointer"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-gray-100">
        <Image
          src={product.image_url || "/assets/images/placeholder.png"}
          alt={product.name}
          fill
          className="object-cover"
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            target.src = "/assets/images/placeholder.png";
          }}
        />
        {product.stock_quantity === 0 && (
          <span className="absolute left-2 top-2 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">
            Out of stock
          </span>
        )}
      </div>

      <div className="flex-1 p-3 flex flex-col gap-2">
        <h3 className="text-[15px] font-normal text-gray-900 line-clamp-2 leading-snug hover:underline">
          {product.name}
        </h3>
        <div className="mt-auto pt-2 flex flex-col">
          <div className="text-lg font-bold text-gray-900">
            ₦{parseFloat(product.price || "0").toLocaleString()}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-gray-900 truncate max-w-[120px]">
              {sellerName}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

// Custom Dropdown Component
const CustomDropdown = ({ 
  value, 
  options, 
  onSelect, 
  isOpen, 
  setIsOpen, 
  placeholder = "Select option",
  disabled = false 
}: { 
  value: string; 
  options: { id: string | number; name: string }[]; 
  onSelect: (val: string) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  placeholder?: string;
  disabled?: boolean;
}) => {
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [setIsOpen]);

  const selectedOption = options.find(opt => opt.id.toString() === value);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center justify-between w-full sm:w-[180px] px-4 py-2.5 bg-white border rounded-full transition-all duration-200 text-left
          ${disabled ? 'opacity-50 cursor-not-allowed bg-gray-50' : 'hover:border-[#008000] hover:shadow-sm cursor-pointer'}
          ${isOpen ? 'border-[#008000] ring-4 ring-[#008000]/5' : 'border-gray-200'}
        `}
      >
        <div className="flex items-center gap-2 overflow-hidden">
          <Location01Icon size={16} className={value ? "text-[#008000]" : "text-gray-400"} />
          <span className={`text-[13px] font-semibold truncate ${value ? "text-gray-900" : "text-gray-500"}`}>
            {selectedOption ? selectedOption.name : placeholder}
          </span>
        </div>
        <ArrowDown01Icon size={16} className={`transition-transform duration-200 shrink-0 ${isOpen ? "rotate-180 text-[#008000]" : "text-gray-400"}`} />
      </button>

      {isOpen && !disabled && (
        <div className="absolute top-full left-0 mt-2 w-full sm:w-[240px] bg-white border border-gray-100 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="max-h-[280px] overflow-y-auto no-scrollbar">
            <button
              onClick={() => { onSelect(""); setIsOpen(false); }}
              className="w-full text-left px-4 py-2.5 text-[13px] font-medium text-gray-500 hover:bg-gray-50 hover:text-[#008000] transition-colors"
            >
              {placeholder}
            </button>
            {options.map((opt) => (
              <button
                key={opt.id}
                onClick={() => { onSelect(opt.id.toString()); setIsOpen(false); }}
                className={`w-full text-left px-4 py-2.5 text-[13px] font-semibold transition-colors
                  ${value === opt.id.toString() 
                    ? "bg-[#008000]/5 text-[#008000]" 
                    : "text-gray-700 hover:bg-gray-50 hover:text-[#008000]"}
                `}
              >
                {opt.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default function Products({
  initialProducts,
  categories,
  initialNext,
  initialPrev,
  initialCount
}: {
  initialProducts: ProductType[] | null | undefined;
  categories: Category[] | null | undefined;
  initialNext?: string | null;
  initialPrev?: string | null;
  initialCount?: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || "");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    searchParams.get('category') ? Number(searchParams.get('category')) : null
  );
  const [selectedStateId, setSelectedStateId] = useState<string>(searchParams.get('state') || "");
  const [selectedLgaId, setSelectedLgaId] = useState<string>(searchParams.get('lga') || "");

  const [isStateOpen, setIsStateOpen] = useState(false);
  const [isLgaOpen, setIsLgaOpen] = useState(false);

  // Use unique names to avoid any potential shadowing issues
  const [locationStates, setLocationStates] = useState<State[]>([]);
  const [locationLgas, setLocationLgas] = useState<LGA[]>([]);

  const [isFirstLoad, setIsFirstLoad] = useState(true);

  const normalizedCategories = Array.isArray(categories) ? categories : [];
  const normalizedInitialProducts = Array.isArray(initialProducts) ? initialProducts : [];

  const [products, setProducts] = useState<ProductType[]>(normalizedInitialProducts);
  const [categoriesState, setCategoriesState] = useState<Category[]>(normalizedCategories);
  const [nextPageUrl, setNextPageUrl] = useState<string | null>(initialNext ?? null);
  const [totalCount, setTotalCount] = useState<number>(initialCount ?? 0);
  const [selectedProduct, setSelectedProduct] = useState<ProductType | null>(null);

  const [isInitialLoading, setIsInitialLoading] = useState(normalizedInitialProducts.length === 0 && (!categories || categories.length === 0));
  const [isFetchingPage, setIsFetchingPage] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  // Load the location filter options. Filters start empty so everyone sees every product.
  useEffect(() => {
    const initFilters = async () => {
      try {
        const statesData = await fetchStates();
        setLocationStates(Array.isArray(statesData) ? statesData : []);
        const queryState = searchParams.get('state');
        if (queryState) {
          const lgasData = await fetchLGAs(Number(queryState));
          setLocationLgas(Array.isArray(lgasData) ? lgasData : []);
        }
      } catch (error) {
        console.error("Init filters error:", error);
      } finally {
        setIsFirstLoad(false);
      }
    };
    initFilters();
    // Runs once on mount; later URL changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the chosen filters in the URL so refresh and back keep them.
  const updateUrl = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const query = params.toString();
    router.replace(query ? `/?${query}` : "/", { scroll: false });
  };

  const selectCategory = (categoryId: number | null) => {
    setSelectedCategoryId(categoryId);
    updateUrl({ category: categoryId ? String(categoryId) : null });
  };

  const clearLocation = () => {
    setSelectedStateId("");
    setSelectedLgaId("");
    setLocationLgas([]);
    updateUrl({ state: null, lga: null });
  };

  const clearAllFilters = () => {
    setSearch("");
    setSelectedCategoryId(null);
    setSelectedStateId("");
    setSelectedLgaId("");
    setLocationLgas([]);
    router.replace("/", { scroll: false });
  };

  const hasActiveFilters = Boolean(search || selectedCategoryId || selectedStateId || selectedLgaId);

  const handleStateChange = async (stateId: string) => {
    setSelectedStateId(stateId);
    setSelectedLgaId("");
    updateUrl({ state: stateId || null, lga: null });
    if (stateId) {
      try {
        const lgasData = await fetchLGAs(Number(stateId));
        setLocationLgas(Array.isArray(lgasData) ? lgasData : []);
      } catch (error) {
        console.error("Fetch LGAs error:", error);
        setLocationLgas([]);
      }
    } else {
      setLocationLgas([]);
    }
  };

  // Handle URL changes
  useEffect(() => {
    const querySearch = searchParams.get('search') || "";
    const queryCategory = searchParams.get('category');
    const queryState = searchParams.get('state');
    const queryLga = searchParams.get('lga');

    setSearch(querySearch);
    setSelectedCategoryId(queryCategory ? Number(queryCategory) : null);
    setSelectedStateId(queryState || "");
    setSelectedLgaId(queryLga || "");
  }, [searchParams]);

  const refreshProducts = useCallback(async () => {
    if (isFirstLoad) return;

    setIsFetchingPage(true);
    try {
      const params: any = {};
      if (search) params.search = search;
      if (selectedCategoryId) params.category = selectedCategoryId;
      if (selectedStateId) params.seller__state = selectedStateId;
      if (selectedLgaId) params.seller__lga = selectedLgaId;

      const data = await fetchProductsPage(undefined, params);
      setProducts(data.results || []);
      setNextPageUrl(data.next);
      setTotalCount(data.count || 0);
      setPageError(null);
    } catch (error) {
      console.error("Refresh products error:", error);
      setPageError("Unable to refresh products. Please try again.");
    } finally {
      setIsFetchingPage(false);
    }
  }, [search, selectedCategoryId, selectedStateId, selectedLgaId, isFirstLoad]);

  useEffect(() => {
    refreshProducts();
  }, [refreshProducts]);

  // Initial fetch if props are missing
  useEffect(() => {
    const fetchInitialData = async () => {
      if (normalizedInitialProducts.length > 0 || (categories && categories.length > 0)) {
        setIsInitialLoading(false);
        return;
      }

      setIsInitialLoading(true);
      try {
        const [productsData, categoriesData] = await Promise.all([
          fetchProductsPage(),
          import("@/lib/categories").then(m => m.fetchCategories())
        ]);

        setProducts(productsData.results || []);
        setCategoriesState(categoriesData || []);
        setNextPageUrl(productsData.next);
        setTotalCount(productsData.count || 0);
      } catch (error) {
        console.error("Failed to fetch initial products:", error);
        setPageError("Failed to load products. Please refresh.");
      } finally {
        setIsInitialLoading(false);
      }
    };

    fetchInitialData();
  }, [normalizedInitialProducts.length, categories]);

  // Products are filtered on the backend
  const filteredProducts = products;

  const observerTarget = useRef<HTMLDivElement>(null);

  const loadMore = useCallback(async () => {
    if (!nextPageUrl || isFetchingPage) return;
    setIsFetchingPage(true);
    setPageError(null);

    try {
      const response = await fetchProductsPage(nextPageUrl);
      setProducts(prev => [...prev, ...(response.results || [])]);
      setNextPageUrl(response.next);
      setTotalCount(response.count || 0);
    } catch (error) {
      console.error("Failed to load more products:", error);
      setPageError("Unable to load products. Please try again.");
    } finally {
      setIsFetchingPage(false);
    }
  }, [nextPageUrl, isFetchingPage]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && nextPageUrl && !isFetchingPage && !pageError) {
          loadMore();
        }
      },
      { threshold: 0.1 }
    );

    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }

    return () => observer.disconnect();
  }, [nextPageUrl, isFetchingPage, pageError, loadMore]);

  const isEmptyState = !isInitialLoading && products.length === 0;

  return (
    <div className="w-full">
      <div className="pb-16">
        {/* Search Bar Container */}
        {/* <div className="flex items-center w-full max-w-2xl bg-white rounded-lg sm:rounded-xl p-1 shadow-2xl group-within:ring-4 group-within:ring-white/10 transition-all h-[52px] sm:h-[58px] overflow-hidden">
          <input
            type="text"
            placeholder="Search for any service..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 px-4 text-zinc-800 placeholder:text-zinc-400 focus:outline-none font-medium bg-transparent text-[14px] sm:text-base h-full"
          />
          <div className="text-black px-5 h-full flex items-center justify-center shrink-0">
            <Search02Icon size={20} />
          </div>
        </div> */}

        <h2 className="mb-4 mt-4 text-base font-semibold text-zinc-950">Best Deals For You</h2>
        <div className="no-scrollbar flex snap-x gap-6 overflow-x-auto px-1 pb-3 pt-1">
          <button
            type="button"
            aria-pressed={selectedCategoryId === null}
            onClick={() => selectCategory(null)}
            className={`flex-none snap-start rounded-full border border-black px-3 py-2 text-sm font-medium leading-5 shadow-[0_2px_0_#000] transition-transform active:translate-y-0.5 ${
              selectedCategoryId === null
                ? "bg-[#008000] text-white"
                : "bg-white text-zinc-950 hover:bg-zinc-50"
            }`}
          >
            All
          </button>

          {categoriesState.map((category) => (
            <button
              key={category.id}
              type="button"
              aria-pressed={selectedCategoryId === category.id}
              onClick={() => selectCategory(category.id)}
              className={`flex-none snap-start rounded-full border border-black px-3 py-2 text-sm font-medium leading-5 shadow-[0_2px_0_#000] transition-transform active:translate-y-0.5 ${
                selectedCategoryId === category.id
                  ? "bg-[#008000] text-white"
                  : "bg-white text-zinc-950 hover:bg-zinc-50"
              }`}
            >
              {category.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-2">
            <CustomDropdown 
              placeholder="All States"
              value={selectedStateId}
              options={locationStates}
              onSelect={handleStateChange}
              isOpen={isStateOpen}
              setIsOpen={setIsStateOpen}
            />

            <CustomDropdown 
              placeholder="All LGAs"
              value={selectedLgaId}
              options={locationLgas}
              onSelect={(lgaId) => {
                setSelectedLgaId(lgaId);
                updateUrl({ lga: lgaId || null });
              }}
              isOpen={isLgaOpen}
              setIsOpen={setIsLgaOpen}
              disabled={!selectedStateId}
            />

            {(selectedStateId || selectedLgaId) && (
              <button
                onClick={clearLocation}
                className="px-4 py-2 text-[12px] font-bold text-red-500 hover:bg-red-50 rounded-full transition-colors flex items-center gap-1"
              >
                <span>✕</span> Clear Filters
              </button>
            )}
          </div>

        <div className="w-full mt-5">
          {pageError && (
            <div className="mb-4 p-4 rounded-lg bg-red-50 border border-red-200 text-red-700">
              {pageError}
            </div>
          )}

          {isInitialLoading ? (
            <div className={`grid gap-4 justify-items-center grid-cols-2 lg:grid-cols-4 w-full`}>
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="w-full rounded-[12px] bg-white border border-gray-200/40 shadow-sm p-4 animate-pulse">
                  <div className="h-28 bg-gray-200 rounded-md mb-4" />
                  <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
                  <div className="h-4 bg-gray-200 rounded w-1/2 mb-4" />
                  <div className="h-8 bg-gray-200 rounded" />
                </div>
              ))}
            </div>
          ) : isEmptyState ? (
            <EmptyState
              message="No matching products found"
              onClearFilters={hasActiveFilters ? clearAllFilters : undefined}
            />
          ) : (
            <>
              <div className={`grid gap-6 justify-items-center transition-all duration-300 grid-cols-2 lg:grid-cols-4 w-full`}>
                {filteredProducts.map((product) => (
                  <ProductCard key={product.id} product={product} onSelect={setSelectedProduct} />
                ))}
              </div>

              <div ref={observerTarget} className="mt-8 w-full flex justify-center pb-8">
                {isFetchingPage && (
                  <div className={`grid gap-6 justify-items-center transition-all duration-300 grid-cols-2 lg:grid-cols-4 w-full`}>
                    {Array.from({ length: 4 }).map((_, index) => (
                      <div key={`skeleton-${index}`} className="w-full rounded-[12px] bg-white border border-gray-200/40 shadow-sm p-4 animate-pulse">
                        <div className="h-28 bg-gray-200 rounded-md mb-4" />
                        <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
                        <div className="h-4 bg-gray-200 rounded w-1/2 mb-4" />
                        <div className="h-8 bg-gray-200 rounded" />
                      </div>
                    ))}
                  </div>
                )}
                {!isFetchingPage && nextPageUrl && (
                  <button
                    type="button"
                    onClick={loadMore}
                    className="rounded-full border border-gray-200 px-6 py-3 text-sm font-semibold text-gray-700 transition-colors hover:border-[#008000] hover:text-[#008000]"
                  >
                    Load more products
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      {selectedProduct && (
        <ProductModal
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
        />
      )}
    </div>
  );
}
