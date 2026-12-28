import type { Metadata } from "next";
import { siteUrl } from "@/lib/app-url";
import { site } from "@/lib/site";

export type PublicPage = {
  path: string;
  /** Guides link to each other and get a share image drawn from their title. */
  kind: "home" | "guide" | "legal";
  /** The heading of the page, and its title in search results. */
  title: string;
  /** Short name for links, such as the one in the footer. */
  label: string;
  description: string;
  /** The day its text last changed in a way readers would notice. Shown on the page and in the sitemap, so keep it true. */
  changed: `${number}-${number}-${number}`;
};

/**
 * Every page that may appear in search results. The sitemap, descriptions,
 * footer, links between guides and "last updated" dates are made from this list,
 * and a test fails if a page is neither here nor closed to search engines.
 * docs/seo.md says how to add one.
 */
export const pages = {
  home: { path: "/", kind: "home", label: "Home", title: site.title, description: site.description, changed: "2026-12-29" },
  mcp: {
    path: "/docs/mcp",
    kind: "guide",
    title: "Make short links by asking Claude: MCP setup",
    label: "Connect an AI assistant",
    description: "Connect Claude Code to TapTrail with one command, then ask it to shorten links, make QR codes and count clicks. Setup, all tools, limits and fixes.",
    changed: "2026-12-29",
  },
  scans: {
    path: "/docs/track-qr-code-scans",
    kind: "guide",
    title: "How to track QR code scans on posters",
    label: "Track QR code scans",
    description: "Count the scans of every poster, flyer or menu separately and for free. How it works, which sizes to print, and what the numbers can’t tell you.",
    changed: "2026-12-28",
  },
  printed: {
    path: "/docs/change-qr-code-link",
    kind: "guide",
    title: "How to change a QR code link after printing",
    label: "Change a printed QR code",
    description: "A printed QR code can lead somewhere new if it holds a short link. How to check yours, what you can change later, and what you can’t.",
    changed: "2026-12-28",
  },
  locks: {
    path: "/docs/password-and-expiring-links",
    kind: "guide",
    title: "Password-protected and expiring links",
    label: "Passwords and end dates",
    description: "Give a short link a password, an end date or a click limit for free. What visitors see, and what a link password does not protect.",
    changed: "2026-12-28",
  },
  clicks: {
    path: "/docs/how-clicks-are-counted",
    kind: "guide",
    title: "Why click counts differ, and how ours work",
    label: "How clicks are counted",
    description: "Bots and chat previews make link clicks look too high. What TapTrail counts, what it leaves out, and where its numbers are only approximate.",
    changed: "2026-12-28",
  },
  bitly: {
    path: "/docs/bitly-alternative",
    kind: "guide",
    title: "TapTrail as a free Bitly alternative",
    label: "Compared with Bitly",
    description: "The free plans of TapTrail and Bitly side by side, with sources and the date we checked. Also where Bitly is the better choice.",
    changed: "2026-12-28",
  },
  report: {
    path: "/report",
    kind: "legal",
    label: "Report a link",
    title: "Report a link",
    description: "Tell TapTrail about a short link that is harmful or breaks the rules. You don’t need an account.",
    changed: "2026-12-23",
  },
  privacy: {
    path: "/privacy",
    kind: "legal",
    label: "Privacy",
    title: "Privacy",
    description: "What TapTrail stores when someone opens a short link, who can see it, and what it never keeps.",
    changed: "2026-12-29",
  },
  terms: {
    path: "/terms",
    kind: "legal",
    label: "Terms of use",
    title: "Terms of use",
    description: "What TapTrail links may be used for, what happens to harmful links, and how to report one.",
    changed: "2026-12-26",
  },
} satisfies Record<string, PublicPage>;

const all: PublicPage[] = Object.values(pages);
export const pagesOf = (kind: PublicPage["kind"]) => all.filter((page) => page.kind === kind);

/** Guides share one drawing. The other pages have an opengraph-image.png in their folder. */
export const shareImage = ({ path }: PublicPage) => path.replace(/^\/docs\//, "/docs/share-image/") + ".png";

/** "2026-12-28" as "December 28, 2026". */
export const readableDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });

/** Next.js replaces nested fields such as `openGraph` as a whole, so each page needs all of them. */
export const pageMetadata = (page: PublicPage): Metadata => {
  const { path, kind, title, description } = page;
  return {
    title: path === "/" ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: site.name,
      locale: "en",
      url: path,
      title,
      description,
      ...(kind === "guide" && {
        images: [{ url: shareImage(page), width: 1200, height: 630, alt: `TapTrail guide: ${title}` }],
      }),
    },
  };
};

/** For pages that belong to one person or are only a step on the way. */
export const hiddenPage = { robots: { index: false, follow: false } } satisfies Metadata;

export const absolute = (path: string) => new URL(path, siteUrl()).href;
