import type { MetadataRoute } from "next";

/** Only the public pages and the files they need. Short links belong to their owners. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: [
        "/$",
        "/privacy$",
        "/report$",
        "/terms$",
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
