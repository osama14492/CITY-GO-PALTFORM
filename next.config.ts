import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [{
      source: "/city-go-logo.png",
      headers: [{ key: "Content-Type", value: "image/webp" }],
    }];
  },
};

export default nextConfig;
