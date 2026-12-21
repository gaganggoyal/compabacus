import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

/**
 * This computer's own network addresses (e.g. 192.168.x.x), so the dev server also works
 * when you open it from a phone on the same Wi-Fi. Only needed for `next dev`; skipped in
 * production, where the sandboxed service isn't allowed to list network interfaces.
 */
function lanAddresses() {
  if (process.env.NODE_ENV === "production") return [];
  try {
    return Object.values(networkInterfaces())
      .flat()
      .filter((i) => i && i.family === "IPv4" && !i.internal)
      .map((i) => i!.address);
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  outputFileTracingIncludes: { "/certificate/*": ["./node_modules/@fontsource/noto-sans*/files/*-400-normal.woff"] },
  async headers() {
    return ["/certificate/:path*", "/admin/:path*", "/api/:path*", "/schools/dashboard/:path*", "/dashboard/:path*", "/exam/:path*"].map(
      (source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      }),
    );
  },
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: lanAddresses(),
  // Apply the same Tailwind loader when building with next build --webpack.
  webpack(config) {
    config.module.rules.push({ test: /globals\.css$/, enforce: "pre", use: ["@tailwindcss/turbopack"] });
    return config;
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
