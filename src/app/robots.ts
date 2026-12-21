import type { MetadataRoute } from "next";
import { ORIGIN } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: ["*", "Googlebot", "Bingbot", "OAI-SearchBot", "PerplexityBot", "ClaudeBot"],
      allow: "/",
      disallow: ["/admin", "/api", "/dashboard", "/exam", "/exam/live", "/certificate", "/schools/dashboard", "/reset-pin"],
    },
    sitemap: ORIGIN + "/sitemap.xml",
    host: ORIGIN,
  };
}
