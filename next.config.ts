import withPWAInit from "@ducanh2912/next-pwa";
import type { NextConfig } from "next";

const withPWA = withPWAInit({
  dest: "public",
  customWorkerSrc: "worker",
  disable: process.env.NODE_ENV === "development",
  // Replaced below by a start-url rule that gives up on a slow network quickly.
  dynamicStartUrl: false,
  cacheOnFrontEndNav: true,
  extendDefaultRuntimeCaching: true,
  workboxOptions: {
    runtimeCaching: [
      {
        // Opening the app: use the network if it answers within 3 seconds,
        // otherwise show the last saved home page straight away.
        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname === "/",
        handler: "NetworkFirst",
        options: {
          cacheName: "start-url",
          networkTimeoutSeconds: 3,
          expiration: { maxEntries: 4 },
        },
      },
    ],
  },
});

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: '/api/backend/:path*',
        destination: 'https://bi-backend-1tf6.onrender.com/:path*',
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
      {
        protocol: 'http',
        hostname: 'res.cloudinary.com',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
};

export default withPWA(nextConfig);
