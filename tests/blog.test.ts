import { existsSync, readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as rss } from "@/app/blog/rss.xml/route";
import sitemap from "@/app/sitemap";
import { drawCover, light, themed } from "@/lib/blog/covers";
import { feed } from "@/lib/blog/feed";
import { allPosts, articleData, findPost, hasBlog, postMetadata, visiblePosts, type Post } from "@/lib/blog/posts";
import { aboutText } from "@/lib/blog/text";
import { pages } from "@/lib/pages";

const text = (slug: string) => readFileSync(`content/blog/${slug}.mdx`, "utf8");
const sample = (slug: string, published: Post["published"]): Post => ({ slug, title: `<${slug}> & more`, description: "It’s “fine”", published, cover: "bars" });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://tap.example");
  vi.stubEnv("VERCEL_ENV", "production");
});
afterEach(() => vi.unstubAllEnvs());

describe("drafts", () => {
  const drafts = allPosts.filter(({ published }) => published === null);

  it("stay out of the live site, whatever else is set", () => {
    vi.stubEnv("BLOG_DRAFTS", "1");
    vi.stubEnv("NODE_ENV", "development");
    for (const draft of drafts) {
      expect(visiblePosts()).not.toContain(draft);
      expect(findPost(draft.slug)).toBeUndefined();
      expect(sitemap().some(({ url }) => url.endsWith(draft.slug))).toBe(false);
    }
  });

  it("stay out of an ordinary build, and show on your own computer", () => {
    vi.stubEnv("VERCEL_ENV", undefined);
    expect(visiblePosts([sample("a", null)])).toHaveLength(0);
    vi.stubEnv("NODE_ENV", "development");
    expect(visiblePosts([sample("a", null)])).toHaveLength(1);
  });

  it("never get into the feed or the sitemap, not even where they show", () => {
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("BLOG_DRAFTS", "1");
    expect(feed([sample("a", null)])).not.toContain("<item>");
    for (const { slug } of drafts) expect(sitemap().some(({ url }) => url.endsWith(slug))).toBe(false);
  });

  it("keep the blog closed until the first post is public", async () => {
    expect(hasBlog()).toBe(allPosts.some(({ published }) => published !== null));
    expect(sitemap().some(({ url }) => url === "https://tap.example/blog")).toBe(hasBlog());
    expect(rss().status).toBe(hasBlog() ? 200 : 404);
  });

  it("are a real 404 on the live site, and so is a post that never was", async () => {
    vi.resetModules();
    vi.doMock("@clerk/nextjs/server", () => ({ clerkMiddleware: () => () => undefined }));
    vi.doMock("@/lib/admin/access", () => ({ adminEmail: () => null }));
    vi.doMock("@/lib/env", () => ({ env: () => ({ NEXT_PUBLIC_APP_URL: "https://tap.example" }) }));
    const { default: proxy } = await import("@/proxy");
    const { NextRequest } = await import("next/server");
    const status = async (path: string) =>
      (await proxy(new NextRequest(`https://tap.example${path}`, { headers: { host: "tap.example" } }), {} as Parameters<typeof proxy>[1]))?.status;
    for (const slug of ["never-was", ...drafts.map((draft) => draft.slug)]) expect(await status(`/blog/${slug}`)).toBe(404);
    for (const path of ["/blog", "/blog/rss.xml", "/blog/share-image/x.png"]) expect(await status(path)).toBe(200);
  });
});

describe("posts", () => {
  it("each have a text, and each text has a post", () => {
    expect(readdirSync("content/blog").sort()).toEqual(allPosts.map(({ slug }) => `${slug}.mdx`).sort());
  });

  it.each(allPosts)("$slug is ready for search results", ({ slug, title, description }) => {
    expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(title.length).toBeLessThanOrEqual(60);
    expect(description.length).toBeGreaterThan(50);
    expect(description.length).toBeLessThanOrEqual(160);
    const { headings, minutes } = aboutText(slug);
    expect(headings.length).toBeGreaterThan(2);
    expect(new Set(headings.map(({ id }) => id)).size).toBe(headings.length);
    // "On this page" shows a heading as it is written, so it holds no Markdown. The page has its own h1.
    for (const heading of headings) expect(heading.title).not.toMatch(/[`*_[\]{}<]/);
    expect(text(slug)).not.toMatch(/^# /m);
    expect(minutes).toBeGreaterThan(1);
  });

  it.each(allPosts)("$slug links only to pages and code that exist", ({ slug }) => {
    const paths = new Set<string>(Object.values(pages).map(({ path }) => path));
    const links = [...text(slug).matchAll(/\]\(([^)]+)\)/g)].map(([, href]) => href);
    expect(links.length).toBeGreaterThan(0);
    for (const href of links) {
      const file = /^https:\/\/github\.com\/ggauravky\/TapTrail\/blob\/main\/(.+)$/.exec(href)?.[1];
      if (file) expect(existsSync(decodeURIComponent(file))).toBe(true);
      else if (href.startsWith("/")) expect(paths).toContain(href);
      else expect(href).toBe("https://github.com/ggauravky/TapTrail");
    }
  });

  it("come newest first", () => {
    const list = visiblePosts([sample("old", "2026-01-01"), sample("new", "2026-03-01"), sample("mid", "2026-02-01")]);
    expect(list.map(({ slug }) => slug)).toEqual(["new", "mid", "old"]);
  });

  it("tell search engines who wrote them and when", () => {
    const post: Post = { ...sample("a", "2026-01-01"), changed: "2026-02-01" };
    expect(articleData(post)).toMatchObject({
      "@type": "Article",
      datePublished: "2026-01-01",
      dateModified: "2026-02-01",
      image: "https://tap.example/blog/share-image/a.png",
      author: { "@type": "Person", name: "Gaurav Kumar Yadav" },
    });
    expect(postMetadata(post)).toMatchObject({ alternates: { canonical: "/blog/a" }, openGraph: { type: "article", publishedTime: "2026-01-01" } });
  });
});

it("writes a feed with safe text and full addresses", () => {
  const xml = feed([sample("a", "2026-01-01")]);
  expect(xml).toContain("<title>&lt;a&gt; &amp; more</title><link>https://tap.example/blog/a</link>");
  expect(xml).toContain("<pubDate>Thu, 01 Jan 2026 00:00:00 GMT</pubDate>");
  expect(xml.match(/<item>/g)).toHaveLength(1);
});

it("draws a cover for each kind, in both sets of colours", () => {
  for (const { cover } of allPosts) for (const colours of [themed, light]) expect(drawCover(cover, colours)).not.toMatch(/undefined|NaN/);
});
