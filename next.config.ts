import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    const frameHeaders = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
    ];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          ...frameHeaders,
        ],
      },
      {
        source: "/",
        headers: [{ key: "Cache-Control", value: "private, no-store" }, ...frameHeaders],
      },
      {
        source: "/settings",
        headers: [{ key: "Cache-Control", value: "private, no-store" }, ...frameHeaders],
      },
      {
        source: "/api/:path*",
        headers: frameHeaders,
      },
    ];
  },
};

export default nextConfig;
