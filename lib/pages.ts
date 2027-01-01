import type { Metadata } from "next";
import { siteUrl } from "@/lib/app-url";
import { site } from "@/lib/site";

export type PublicPage = {
  path: string;
  /** "docs" is the docs home, "app" the guide for one AI app. Only the home page has a share image of its own. */
  kind: "home" | "docs" | "guide" | "app" | "blog" | "legal";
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
  home: { path: "/", kind: "home", label: "Home", title: site.title, description: site.description, changed: "2026-12-31" },
  docs: {
    path: "/docs",
    kind: "docs",
    title: "TapTrail docs",
    label: "Docs",
    description: "Guides for TapTrail: connect your AI assistant, change printed QR codes, set passwords and end dates, and understand your click counts.",
    changed: "2027-01-01",
  },
  start: {
    path: "/docs/getting-started",
    kind: "guide",
    title: "Make your first short link",
    label: "Getting started",
    description: "Sign up with Google, make a short link with a name of your own, share it or print its QR code, and see your first clicks. Four steps.",
    changed: "2026-12-31",
  },
  passkeys: {
    path: "/docs/passkeys",
    kind: "guide",
    title: "Sign in to TapTrail with a passkey",
    label: "Passkeys",
    description: "Add a passkey to your TapTrail account and sign in with your fingerprint, face or screen lock. How to add, name and remove one, and what is stored.",
    changed: "2026-12-31",
  },
  bio: {
    path: "/docs/bio-page",
    kind: "guide",
    title: "Make a bio page for your links",
    label: "Bio page",
    description: "Put your links under one address, such as /@your-name. How to choose a name, add and order links, publish the page, and what its click counts mean.",
    changed: "2027-01-01",
  },
  campaigns: {
    path: "/docs/campaigns",
    kind: "guide",
    title: "Group links into campaigns",
    label: "Campaigns",
    description: "Put links that belong together into a campaign, see their clicks as one number, and compare campaigns. How counting works when a link moves.",
    changed: "2027-01-01",
  },
  csv: {
    path: "/docs/csv-upload",
    kind: "guide",
    title: "Make many short links from a CSV file",
    label: "CSV upload",
    description: "Upload a spreadsheet and get a short link for every row. The columns, dates and time zones, what happens to rows with a problem, and the limits.",
    changed: "2027-01-01",
  },
  teams: {
    path: "/docs/teams",
    kind: "guide",
    title: "Share links with a team",
    label: "Teams",
    description: "Work on short links together without sharing a password. How to invite people, what owners, editors and viewers can do, and how to leave or close a team.",
    changed: "2027-01-01",
  },
  api: {
    path: "/docs/api",
    kind: "guide",
    title: "TapTrail API: make short links from your own programs",
    label: "API",
    description: "Make, change and list short links and read their clicks over a free JSON API. Keys, examples with curl and JavaScript, limits, errors and OpenAPI file.",
    changed: "2027-01-01",
  },
  mcp: {
    path: "/docs/mcp",
    kind: "guide",
    title: "Make short links with your AI assistant: MCP setup",
    label: "Connect an AI assistant",
    description: "Connect your AI assistant to TapTrail, then ask it to shorten links, make QR codes and count clicks. Setup for each app, all tools, limits and fixes.",
    changed: "2026-12-31",
  },
  prompts: {
    path: "/docs/prompts",
    kind: "guide",
    title: "Example prompts for short links",
    label: "Example prompts",
    description: "Prompts to copy into your AI assistant: shorten and name links, find them, count clicks, make QR codes and turn links off. In English and Hinglish.",
    changed: "2026-12-30",
  },
  claudeCode: {
    path: "/docs/mcp/claude-code",
    kind: "app",
    title: "Connect Claude Code to TapTrail",
    label: "Claude Code",
    description: "Add the TapTrail MCP server to Claude Code with a sign-in or an API key. Exact commands, how to check it, common errors and how to disconnect.",
    changed: "2026-12-30",
  },
  codex: {
    path: "/docs/mcp/codex",
    kind: "app",
    title: "Connect Codex to TapTrail",
    label: "Codex",
    description: "Add the TapTrail MCP server to Codex with two commands or config.toml. Exact steps, how to check it, common errors and how to disconnect.",
    changed: "2026-12-30",
  },
  antigravity: {
    path: "/docs/mcp/antigravity",
    kind: "app",
    title: "Connect Antigravity to TapTrail",
    label: "Antigravity",
    description: "Add the TapTrail MCP server to the Antigravity app, CLI or IDE. Exact steps and config, how to check it, common errors and how to disconnect.",
    changed: "2026-12-30",
  },
  geminiApp: {
    path: "/docs/mcp/gemini-app",
    kind: "app",
    title: "Connect the Gemini app to TapTrail",
    label: "Gemini app",
    description: "Add TapTrail to the Gemini app as a custom app. Who can use custom apps, each step, how to check it, common errors and how to disconnect.",
    changed: "2026-12-30",
  },
  claudeApp: {
    path: "/docs/mcp/claude-app",
    kind: "app",
    title: "Connect the Claude app to TapTrail",
    label: "Claude app",
    description: "Add TapTrail to the Claude app as a custom connector on the web, desktop and phone. Plan limits, each step, common errors and how to disconnect.",
    changed: "2026-12-30",
  },
  chatgpt: {
    path: "/docs/mcp/chatgpt",
    kind: "app",
    title: "Connect ChatGPT to TapTrail",
    label: "ChatGPT",
    description: "Add TapTrail to ChatGPT on the web as a custom MCP server. Which plans can do it, each step, common errors and how to disconnect.",
    changed: "2026-12-30",
  },
  cursor: {
    path: "/docs/mcp/cursor",
    kind: "app",
    title: "Connect Cursor to TapTrail",
    label: "Cursor",
    description: "Add the TapTrail MCP server to Cursor, now called Grok Build, in the editor or the terminal. Exact config, common errors and how to disconnect.",
    changed: "2026-12-30",
  },
  vscode: {
    path: "/docs/mcp/vs-code",
    kind: "app",
    title: "Connect VS Code to TapTrail",
    label: "VS Code",
    description: "Add the TapTrail MCP server to GitHub Copilot in VS Code. Exact steps and config, how to check it, common errors and how to disconnect.",
    changed: "2026-12-30",
  },
  geminiCli: {
    path: "/docs/mcp/gemini-cli",
    kind: "app",
    title: "Connect Gemini CLI to TapTrail",
    label: "Gemini CLI",
    description: "Add the TapTrail MCP server to Gemini CLI, and who can still use it since June 2026. Exact commands, common errors and how to disconnect.",
    changed: "2026-12-30",
  },
  otherApps: {
    path: "/docs/mcp/other-apps",
    kind: "app",
    title: "Connect another MCP app to TapTrail",
    label: "Other MCP apps",
    description: "What an app needs to work with the TapTrail MCP server, the address and header to enter, and why some apps cannot connect.",
    changed: "2026-12-30",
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
  broken: {
    path: "/docs/broken-link-check",
    kind: "guide",
    title: "Find broken links before your visitors do",
    label: "Broken link check",
    description: "TapTrail looks at the pages behind your short links and marks a link as broken after failed checks on three days. How it decides, and how to turn it off.",
    changed: "2026-12-31",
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
  /** Closed until the first post is public, see hasBlog(). Posts are in lib/blog/posts.ts. */
  blog: {
    path: "/blog",
    kind: "blog",
    title: "The TapTrail blog",
    label: "Blog",
    description: "Notes on building a URL shortener: how clicks are counted, how redirects stay fast, and how AI assistants make short links.",
    changed: "2026-12-30",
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
    changed: "2027-01-01",
  },
  terms: {
    path: "/terms",
    kind: "legal",
    label: "Terms of use",
    title: "Terms of use",
    description: "What TapTrail links may be used for, what happens to harmful links, and how to report one.",
    changed: "2027-01-01",
  },
} satisfies Record<string, PublicPage>;

const all: PublicPage[] = Object.values(pages);
export const pagesOf = (kind: PublicPage["kind"]) => all.filter((page) => page.kind === kind);

/** One drawing serves all pages but the home page, which has an opengraph-image.png in its folder. */
export const drawnPages = all.filter((page) => page.kind !== "home");
/** "/docs/mcp/codex" has its image at "/docs/share-image/mcp-codex.png". */
export const shareImage = ({ path }: PublicPage) =>
  `/docs/share-image/${path.replace(/^\/(?:docs\/)?/, "").replaceAll("/", "-")}.png`;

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
      ...(kind !== "home" && {
        images: [{ url: shareImage(page), width: 1200, height: 630, alt: `TapTrail: ${title}` }],
      }),
    },
  };
};

/** For pages that belong to one person or are only a step on the way. */
export const hiddenPage = { robots: { index: false, follow: false } } satisfies Metadata;

export const absolute = (path: string) => new URL(path, siteUrl()).href;
