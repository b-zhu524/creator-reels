import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Playwright builds into its own folder so it can't disturb a running `pnpm dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The dev badge covers the bottom-left corner in screenshots and catches taps.
  devIndicators: false,
};

export default nextConfig;
