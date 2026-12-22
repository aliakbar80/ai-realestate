import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: false,
  // Allow the sandbox live-preview host to load dev assets.
  allowedDevOrigins: ["*.e2b.app"],
};

export default nextConfig;
