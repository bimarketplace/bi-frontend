import { fetchProductById } from "@/lib/products";
import { Metadata } from "next";
import SharedProductModal from "./SharedProductModal";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const product = await fetchProductById(parseInt(id));
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.bimarketplace.org";
    const imageUrl = new URL(
      product.image_url || "/assets/images/sale-fast.png",
      siteUrl
    ).toString();
    const shareTitle = `${product.name} | ${product.seller?.username || "BI Marketplace"}`;
    
    return {
      title: shareTitle,
      description: product.description,
      openGraph: {
        title: shareTitle,
        description: product.description,
        url: new URL(`/products/${id}?openModal=1`, siteUrl).toString(),
        images: [{ url: imageUrl, alt: product.name }],
        type: "article",
      },
      twitter: {
        card: "summary_large_image",
        title: shareTitle,
        description: product.description,
        images: [{ url: imageUrl, alt: product.name }],
      },
    };
  } catch (error) {
    return {
      title: "Product Not Found | BI Marketplace",
    };
  }
}

// Product links (shared on WhatsApp, old bookmarks) open the product pop-up.
// This route stays so link previews keep their title, photo and price.
export default async function Page({ params }: Props) {
  const { id } = await params;
  const product = await fetchProductById(parseInt(id));

  // JSON-LD for Product
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": product.name,
    "image": product.image_url,
    "description": product.description,
    "offers": {
      "@type": "Offer",
      "price": product.price,
      "priceCurrency": "NGN",
      "availability": "https://schema.org/InStock",
      "url": `https://www.bimarketplace.org/products/${id}`
    },
    "seller": {
      "@type": "Person",
      "name": product.seller.username
    }
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SharedProductModal product={product} />
    </>
  );
}
