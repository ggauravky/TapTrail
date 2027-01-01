import type { Day } from "@/lib/stats/series";

/**
 * The one story on the landing page: Gaurav, a portfolio, and what TapTrail shows about it.
 * Every section takes its numbers from here, so they agree. The pages are real, the numbers are made up.
 */
export const person = { name: "Gaurav", work: "AI/ML & Full Stack Developer", page: "gaurav", site: "https://ggauravky.vercel.app" };

export const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

type Row = { label: string; clicks: number };
type SampleLink = {
  name: string;
  destination: string;
  /** The last 30 days, oldest first. */
  days: readonly number[];
  /** Left out of the clicks. */
  bots: number;
  places: readonly Row[];
  devices: readonly Row[];
  sources: readonly Row[];
};

export const portfolio: SampleLink = {
  name: "gaurav",
  destination: "ggauravky.vercel.app/projects?ref=instagram",
  bots: 31,
  days: [1, 2, 1, 3, 2, 0, 1, 3, 4, 3, 5, 2, 2, 4, 5, 6, 4, 3, 5, 7, 6, 3, 3, 4, 6, 5, 9, 3, 7, 8],
  places: [{ label: "Maharashtra", clicks: 68 }, { label: "Karnataka", clicks: 31 }, { label: "Bavaria", clicks: 18 }],
  devices: [{ label: "Phone", clicks: 89 }, { label: "Desktop", clicks: 23 }, { label: "Tablet", clicks: 5 }],
  sources: [{ label: "instagram.com", clicks: 52 }, { label: "Direct or unknown", clicks: 41 }, { label: "wa.me", clicks: 24 }],
};

export const project: SampleLink = {
  name: "latest-app",
  destination: "ggauravky.vercel.app/projects/taptrail",
  bots: 52,
  days: [4, 6, 5, 7, 7, 3, 4, 6, 8, 8, 10, 6, 4, 9, 9, 12, 10, 7, 11, 13, 11, 8, 7, 10, 13, 11, 13, 10, 3, 6],
  places: [{ label: "Maharashtra", clicks: 112 }, { label: "Karnataka", clicks: 78 }, { label: "Bavaria", clicks: 51 }],
  devices: [{ label: "Phone", clicks: 158 }, { label: "Desktop", clicks: 67 }, { label: "Tablet", clicks: 16 }],
  sources: [{ label: "instagram.com", clicks: 97 }, { label: "Direct or unknown", clicks: 88 }, { label: "google.com", clicks: 56 }],
};

export const booking: SampleLink = {
  name: "book-a-call",
  destination: "ggauravky.vercel.app/services",
  bots: 13,
  days: [1, 1, 1, 2, 1, 1, 0, 2, 2, 2, 3, 1, 1, 2, 3, 3, 2, 2, 3, 4, 3, 2, 1, 3, 3, 3, 4, 2, 2, 4],
  places: [{ label: "Maharashtra", clicks: 35 }, { label: "Karnataka", clicks: 19 }, { label: "Bavaria", clicks: 10 }],
  devices: [{ label: "Phone", clicks: 41 }, { label: "Desktop", clicks: 19 }, { label: "Tablet", clicks: 4 }],
  sources: [{ label: "instagram.com", clicks: 24 }, { label: "wa.me", clicks: 22 }, { label: "Direct or unknown", clicks: 18 }],
};

/** Most clicks first, as in the dashboard. */
export const links = [project, portfolio, booking] as const;

export const total = ({ days }: SampleLink) => sum(days);
export const allClicks = sum(links.map(total));

/** Seven days, and the seven before them, for the chart in the hero and the answer of the assistant. */
export const week = portfolio.days.slice(-7);
export const clicksThisWeek = sum(week);
export const clicksWeekBefore = sum(portfolio.days.slice(-14, -7));

export const campaign = { name: "My work", links: [portfolio, booking] as const, clicks: total(portfolio) + total(booking) };

/** As the charts of the dashboard want it. The dates are fixed, because the page is built ahead of time. */
export const toSeries = (days: readonly number[]): Day[] =>
  days.map((clicks, index) => ({
    day: new Date(Date.UTC(2026, 10, 1 + index)).toISOString().slice(0, 10),
    clicks,
    visitors: Math.ceil(clicks * 0.7),
  }));

/** A file with one mistake. `npm test` checks that TapTrail would refuse exactly that row. */
export const fileRows = [
  { name: "chat-app", destination: "ggauravky.vercel.app/projects/real-time-chat-app" },
  { name: "truecert", destination: "ggauravky.vercel.app/projects/truecert" },
  { name: "instax", destination: "ggauravky/projects/instax" },
  { name: "my-blog", destination: "ggauravky.vercel.app/blog" },
  { name: "my-journey", destination: "ggauravky.vercel.app/journey" },
] as const;
