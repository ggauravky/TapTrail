import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { BIO_PATHS } from "./lib/bio/paths";
import { SHORT_LINK_PATHS } from "./lib/links/code";
import { pagePolicy, VISITOR_POLICY } from "./lib/security/policy";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // "@" starts a parallel route in the app folder, so a bio page lives at /p/name inside.
  // These run before the route for short links.
  rewrites: async () => BIO_PATHS.map((source) => ({ source, destination: "/p/:name" })),
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        {
          key: "Content-Security-Policy",
          value: pagePolicy(process.env.NODE_ENV === "development"),
        },
        // Vercel says this on its own preview addresses, but not on a custom domain for one.
        ...(process.env.VERCEL_ENV === "preview" ? [{ key: "X-Robots-Tag", value: "noindex" }] : []),
      ],
    },
    // The last rule wins. What a short link shows itself needs far less than our own pages.
    ...[SHORT_LINK_PATHS, "/i/:id", "/p/:name", ...BIO_PATHS].map((source) => ({
      source,
      headers: [{ key: "Content-Security-Policy", value: VISITOR_POLICY }],
    })),
  ],
};

export default withSentryConfig(createMDX()(nextConfig), {
  org: "me-3wa",
  project: "taptrail",
  // Only set in Vercel. Without it the build works, but uploads no source maps.
  authToken: process.env.SENTRY_AUTH_TOKEN,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  silent: !process.env.CI,
  telemetry: false,
});
