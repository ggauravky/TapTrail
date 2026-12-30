import { author, FEED, lastChange, postPath, type Post } from "@/lib/blog/posts";
import { absolute, pages } from "@/lib/pages";
import { site } from "@/lib/site";

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const plain = (text: string) => text.replace(/[&<>"']/g, (letter) => escapes[letter]);
const time = (day: string) => new Date(`${day}T00:00:00Z`).toUTCString();

/** RSS 2.0. Drafts never get in, not even on your own computer. */
export function feed(posts: Post[]): string {
  const items = posts.flatMap((post) => {
    if (!post.published) return [];
    const url = plain(absolute(postPath(post)));
    return `<item><title>${plain(post.title)}</title><link>${url}</link><guid isPermaLink="true">${url}</guid><pubDate>${time(post.published)}</pubDate><dc:creator>${plain(author.name)}</dc:creator><description>${plain(post.description)}</description></item>`;
  });
  const newest = posts.flatMap((post) => lastChange(post) ?? []).sort().at(-1);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>${plain(site.name)} blog</title><link>${plain(absolute(pages.blog.path))}</link><description>${plain(pages.blog.description)}</description><language>en</language><atom:link href="${plain(absolute(FEED))}" rel="self" type="application/rss+xml"/>${newest ? `<lastBuildDate>${time(newest)}</lastBuildDate>` : ""}${items.join("")}</channel></rss>
`;
}
