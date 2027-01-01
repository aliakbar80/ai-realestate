import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: false,
  // Allow the sandbox live-preview host to load dev assets.
  allowedDevOrigins: ["*.e2b.app"],
  // Mini Apps are embedded in iframes (Bale Web) / webviews (Telegram, Bale, Android).
  // Allow embedding only by those hosts; browsers (and 'self') keep normal embedding rights.
  // X-Frame-Options is deliberately NOT set: Bale Web requires it to be absent.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self' https://*.bale.ai https://*.telegram.org https://*.telegram.me https://web.telegram.org",
          },
        ],
      },
      {
        source: "/models/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
      {
        source: "/vendor/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
