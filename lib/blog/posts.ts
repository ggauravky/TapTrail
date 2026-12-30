import type { Metadata } from "next";
import { absolute, pages } from "@/lib/pages";
import { site } from "@/lib/site";

type Day = `${number}-${number}-${number}`;

export type Post = {
  /** Its address is /blog/<slug>, and its text is in content/blog/<slug>.mdx. Never change it after publishing. */
  slug: string;
  title: string;
  description: string;
  /** The day it goes public. Without one it is a draft, which only `npm run dev` shows. */
  published: Day | null;
  /** Set this when the text changes in a way readers would notice. */
  changed?: Day;
  cover: "bars" | "chat" | "path";
};

/** Every post. docs/seo.md says how to add and publish one. */
export const allPosts: Post[] = [
  {
    slug: "how-we-count-clicks",
    title: "How we count clicks on a short link",
    description: "What happens between a tap and a number: which visits are left out, why no visit counts twice, and what our click counts still get wrong.",
    published: "2026-12-30",
    cover: "bars",
  },
  {
    slug: "building-an-mcp-server",
    title: "Building an MCP server for short links",
    description: "Seven small tools let an AI assistant make and check short links. How we handle names, repeated requests, keys and text that nobody should trust.",
    published: "2026-12-30",
    cover: "chat",
  },
  {
    slug: "keeping-redirects-fast",
    title: "Keeping redirects fast while counting clicks",
    description: "A short link should feel like no stop at all. What we moved out of the way of a redirect, and where we chose to be slower on purpose.",
    published: "2026-12-30",
    cover: "path",
  },
];

/** True on your own computer. BLOG_DRAFTS=1 also shows drafts in a build, but never on the live site. */
const showsDrafts = () =>
  process.env.VERCEL_ENV !== "production" && (process.env.NODE_ENV === "development" || process.env.BLOG_DRAFTS === "1");

/** The posts that may be seen here, newest first and drafts before them. */
export function visiblePosts(from: Post[] = allPosts): Post[] {
  const drafts = showsDrafts();
  return from
    .filter(({ published }) => published !== null || drafts)
    .sort((a, b) => (b.published ?? "9").localeCompare(a.published ?? "9"));
}

/** Until the first post is public there is no blog: no page, no links to it and no place in the sitemap. */
export const hasBlog = () => visiblePosts().length > 0;

export const findPost = (slug: string) => visiblePosts().find((post) => post.slug === slug);

export const postPath = ({ slug }: Post) => `/blog/${slug}`;
export const postImage = ({ slug }: Post) => `/blog/share-image/${slug}.png`;
export const lastChange = ({ published, changed }: Post) => changed ?? published;

export const author = { name: "Gaurav Kumar Yadav", url: new URL(site.repo).origin + "/ggauravky" } as const;

export const FEED = "/blog/rss.xml";
/** Tells feed readers where the feed is. */
export const feedLink = { "application/rss+xml": [{ url: FEED, title: `${site.name} blog` }] };

export function postMetadata(post: Post): Metadata {
  const { title, description, published } = post;
  const path = postPath(post);
  return {
    title,
    description,
    authors: [author],
    alternates: { canonical: path, types: feedLink },
    openGraph: {
      type: "article",
      siteName: site.name,
      locale: "en",
      url: path,
      title,
      description,
      authors: [author.name],
      ...(published && { publishedTime: published, modifiedTime: lastChange(post) ?? published }),
      images: [{ url: postImage(post), width: 1200, height: 630, alt: `TapTrail blog: ${title}` }],
    },
  };
}

export const articleData = (post: Post) => ({
  "@type": "Article",
  headline: post.title,
  description: post.description,
  ...(post.published && { datePublished: post.published, dateModified: lastChange(post) }),
  mainEntityOfPage: absolute(postPath(post)),
  image: absolute(postImage(post)),
  author: { "@type": "Person", ...author },
  publisher: { "@type": "Organization", name: site.name, url: absolute("/") },
  isPartOf: { "@type": "Blog", name: `${site.name} blog`, url: absolute(pages.blog.path) },
});
