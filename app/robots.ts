import type { MetadataRoute } from "next";

/** Only the landing page and the files it needs. Short links belong to their owners. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: [
        "/$",
        "/_next/",
        "/contours.svg",
        "/favicon.ico",
        "/icon",
        "/apple-icon.png",
        "/opengraph-image.png",
        "/manifest.webmanifest",
      ],
      disallow: "/",
    },
  };
}
