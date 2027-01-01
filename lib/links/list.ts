/** What the list of links shows, as its address says it. Shared by the browser and the server. */

export const PAGE_SIZE = 20;
/** Longest list of single links in one request, and of QR codes in one file. "All matching" has no such limit. */
export const BULK_LIMIT = 500;
const SEARCH_MAX = 100;
const WORDS_MAX = 8;

export const shows = { all: "All", on: "On", off: "Off", broken: "Broken" } as const;
export const orders = { newest: "Newest first", clicks: "Most clicks" } as const;

export type ListView = { q: string; show: keyof typeof shows; tag: string; /** The id of a campaign, or empty. */ campaign: string; sort: keyof typeof orders; page: number };
export const everything: ListView = { q: "", show: "all", tag: "", campaign: "", sort: "newest", page: 1 };

const one = (value: unknown): string => (Array.isArray(value) ? one(value[0]) : typeof value === "string" ? value : "");
export const cleanSearch = (text: string) => text.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, SEARCH_MAX).trim();
export const wordsOf = (q: string) => [...new Set(q.toLowerCase().split(" ").filter(Boolean))].slice(0, WORDS_MAX);

/** Reads any address, or any value a browser sends. Nonsense becomes the normal list, never an error. */
export function readView(from: Record<string, unknown>): ListView {
  const show = one(from.show), sort = one(from.sort);
  const page = Number(typeof from.page === "number" ? from.page : one(from.page));
  return {
    q: cleanSearch(one(from.q)),
    show: Object.hasOwn(shows, show) ? (show as ListView["show"]) : "all",
    tag: one(from.tag).slice(0, SEARCH_MAX),
    campaign: /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(one(from.campaign)) ? one(from.campaign) : "",
    sort: Object.hasOwn(orders, sort) ? (sort as ListView["sort"]) : "newest",
    page: Number.isInteger(page) && page > 0 && page < 1_000_000 ? page : 1,
  };
}

/** The address of a view. What is normal is left out, so the plain list has a plain address. */
export function listPath(view: ListView): string {
  const params = new URLSearchParams();
  for (const name of ["q", "show", "tag", "campaign", "sort", "page"] as const) if (view[name] !== everything[name]) params.set(name, String(view[name]));
  return params.size > 0 ? `/dashboard/links?${params}` : "/dashboard/links";
}

/** Which links are in the list, whatever their order and page. */
export const sameLinks = (a: ListView, b: ListView) => a.q === b.q && a.show === b.show && a.tag === b.tag && a.campaign === b.campaign;
export const isFiltered = (view: ListView) => !sameLinks(view, everything);

/** What people type before many links are deleted. The number is in it, so nobody can miss it. */
export const deletePhrase = (count: number) => `delete ${count}`;
export const isDeletePhrase = (typed: unknown, count: number) =>
  typeof typed === "string" && typed.trim().toLowerCase().replace(/\s+/g, " ").replace(/(?<=\d)[,.](?=\d{3})/g, "") === deletePhrase(count);
