import type { Metadata } from "next";
import { siteUrl } from "@/lib/app-url";
import { site } from "@/lib/site";

export type PublicPage = {
  path: string;
  title: string;
  description: string;
  /** The day its text last changed in a way readers would notice. Goes into the sitemap, so keep it true. */
  changed: string;
};

/**
 * Every page that may appear in search results. The sitemap is made from this
 * list, and a test fails if a page is neither here nor closed to search engines.
 */
export const pages = {
  home: { path: "/", title: site.title, description: site.description, changed: "2026-12-27" },
  report: {
    path: "/report",
    title: "Report a link",
    description: "Tell TapTrail about a short link that is harmful or breaks the rules. You don’t need an account.",
    changed: "2026-12-23",
  },
  privacy: {
    path: "/privacy",
    title: "Privacy",
    description: "What TapTrail stores when someone opens a short link, who can see it, and what it never keeps.",
    changed: "2026-12-26",
  },
  terms: {
    path: "/terms",
    title: "Terms of use",
    description: "What TapTrail links may be used for, what happens to harmful links, and how to report one.",
    changed: "2026-12-26",
  },
} satisfies Record<string, PublicPage>;

/** Next.js replaces nested fields such as `openGraph` as a whole, so each page needs all of them. */
export const pageMetadata = ({ path, title, description }: PublicPage): Metadata => ({
  title: path === "/" ? { absolute: title } : title,
  description,
  alternates: { canonical: path },
  openGraph: { type: "website", siteName: site.name, locale: "en", url: path, title, description },
});

/** For pages that belong to one person or are only a step on the way. */
export const hiddenPage = { robots: { index: false, follow: false } } satisfies Metadata;

export const absolute = (path: string) => new URL(path, siteUrl()).href;
