import type { MetadataRoute } from "next";
import { absolute } from "@/lib/pages";

/**
 * Only addresses for programs are closed here. Everything else that should stay
 * out of search results says "noindex" itself, and a search engine can only read
 * that if it may open the page: short links, image pages, sign-in, the dashboard.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/__clerk/"] },
    sitemap: absolute("/sitemap.xml"),
  };
}
