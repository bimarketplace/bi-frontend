import React, { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import Navbar from "@/components/layout/Navbar";
// import WhatsAppFloat from "@/components/layout/WhatsAppFloat";
import CartFloat from "@/components/layout/CartFloat";
import InstallPrompt from '@/components/layout/InstallPrompt';
import OfflineFallback from '@/components/layout/OfflineFallback';
import { Analytics } from "@vercel/analytics/next";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: "BI - The Ultimate Marketplace",
  description: "Discover BI, the ultimate marketplace for all your products. Shop from a wide range of verified sellers, enjoy secure payments, fast delivery, and top-notch customer support.",
  keywords: ["marketplace", "ecommerce", "shopping", "buy online", "sell online", "BI marketplace", "products"],
  manifest: "/manifest.json",
  applicationName: "BI Marketplace",
  appleWebApp: {
    capable: true,
    title: "BI",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: "/icon512_rounded.png",
    apple: "/icon512_rounded.png",
  },
  openGraph: {
    title: "BI - The Ultimate Marketplace",
    description: "Discover BI, the ultimate marketplace for all your products. Shop from a wide range of verified sellers, enjoy secure payments, fast delivery, and top-notch customer support.",
    url: "/",
    siteName: "BI Marketplace",
    images: [
      {
        url: "/icon512_rounded.png", // Assuming this acts as our logo, adjust if there's a specific logo URL
        width: 512,
        height: 512,
        alt: "BI Logo",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BI - The Ultimate Marketplace",
    description: "Discover BI, the ultimate marketplace for all your products. Shop from a wide range of verified sellers, enjoy secure payments, fast delivery, and top-notch customer support.",
    images: ["/icon512_rounded.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  // App-like: no pinch or double-tap zoom.
  maximumScale: 1,
  userScalable: false,
  // Lets the app draw under the notch; pages pad with env(safe-area-inset-*).
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${outfit.variable} antialiased`}
      >
        <Providers>
          <Suspense fallback={null}>
            <Navbar />
          </Suspense>
          <main id="main-content">
            {children}
          </main>
          <CartFloat />
          {/* <WhatsAppFloat /> */}
          <InstallPrompt />
          {/* <OfflineFallback /> */}
          <Analytics />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "Organization",
                "name": "BI Marketplace",
                "url": "https://www.bimarketplace.org",
                "logo": "https://www.bimarketplace.org/icon512_rounded.png",
                "description": "The ultimate marketplace for all your products. Shop from verified sellers.",
                "sameAs": [
                  "https://twitter.com/bimarketplace",
                  "https://instagram.com/bimarketplace"
                ]
              }),
            }}
          />
        </Providers>
      </body>
    </html>
  );
}
