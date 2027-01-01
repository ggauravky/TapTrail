import { pages, type PublicPage } from "@/lib/pages";

export type Topic = { name: string; about: string; pages: PublicPage[] };

/** The order of the sidebar, the docs home and "previous" and "next". A test fails if a page is missing here. */
export const topics: Topic[] = [
  {
    name: "Start here",
    about: "Your account and your first link.",
    pages: [pages.start, pages.passkeys],
  },
  {
    name: "Links and QR codes",
    about: "Print once, change later, and lock what is private.",
    pages: [pages.printed, pages.scans, pages.locks, pages.broken, pages.campaigns, pages.csv],
  },
  {
    name: "Pages, teams and programs",
    about: "Show your links, share them, and use them in code.",
    pages: [pages.bio, pages.teams, pages.api],
  },
  {
    name: "Clicks and comparison",
    about: "What the numbers mean, and how we compare.",
    pages: [pages.clicks, pages.bitly],
  },
  {
    name: "AI assistants",
    about: "Make and check links by asking.",
    pages: [pages.mcp, pages.prompts],
  },
  {
    name: "Set up your app",
    about: "One guide for each AI app.",
    pages: [
      pages.claudeCode,
      pages.codex,
      pages.antigravity,
      pages.geminiApp,
      pages.claudeApp,
      pages.chatgpt,
      pages.cursor,
      pages.vscode,
      pages.geminiCli,
      pages.otherApps,
    ],
  },
];

const order = topics.flatMap((topic) => topic.pages);
export const topicOf = (page: PublicPage) => topics.find((topic) => topic.pages.includes(page));

export function neighbours(page: PublicPage) {
  const at = order.indexOf(page);
  return { previous: at > 0 ? order[at - 1] : undefined, next: at < 0 ? undefined : order[at + 1] };
}
