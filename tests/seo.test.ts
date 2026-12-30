import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PUBLIC } from "@/lib/mcp/oauth";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { imageHtml } from "@/lib/images/page";
import { hasBlog } from "@/lib/blog/posts";
import { visitorPage } from "@/lib/links/visitor-page";
import { absolute, drawnPages, hiddenPage, pageMetadata, pages, pagesOf, readableDate, shareImage, type PublicPage } from "@/lib/pages";

const all: PublicPage[] = Object.values(pages);
const read = (file: string) => readFileSync(file, "utf8");
const files = (name: string) =>
  readdirSync("app", { recursive: true, encoding: "utf8" })
    .filter((file) => file.split(sep).at(-1) === name)
    .map((file) => join("app", file));
/** "app/sign-in/[[...sign-in]]/page.tsx" is "/sign-in/[[...sign-in]]". */
const pathOf = (file: string) => "/" + relative("app", file).split(sep).slice(0, -1).join("/");

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://tap.example");
  vi.stubEnv("VERCEL_ENV", "production");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("which pages search engines may show", () => {
  const routes = files("page.tsx").map((file) => [pathOf(file), file]);

  it("finds the pages", () => expect(routes.length).toBeGreaterThan(10));

  it.each(routes)("%s is either in the public list or says noindex", (path, file) => {
    const page = all.find((one) => one.path === path);
    if (path === "/blog/[slug]") return expect(read(file)).toContain("postMetadata(post)"); // tests/blog.test.ts
    if (page) {
      expect(read(file)).toContain("pageMetadata(pages.");
      expect(read(file)).not.toContain("hiddenPage");
      return;
    }
    const parts = path.split("/").slice(1);
    const layouts = parts.map((_, at) => join("app", ...parts.slice(0, at + 1), "layout.tsx"));
    const sources = [file, ...layouts].flatMap((one) => files(one.split(sep).at(-1) ?? "").includes(one) ? [read(one)] : []);
    expect(sources.some((source) => /\bhiddenPage\b(?!.*from)/.test(source))).toBe(true);
    // A page below may not open itself up again.
    for (const source of sources) expect(source).not.toMatch(/robots:\s*\{/);
  });

  it("lists only pages that exist", () => {
    for (const { path } of all) expect(routes.map(([route]) => route)).toContain(path);
  });
});

describe("addresses that must never be found by searching", () => {
  /** What may answer without "noindex", and why. */
  const open: Record<string, string> = {
    "/docs/share-image/[page]": "pictures of the public guides",
    "/blog/share-image/[post]": "pictures of the published posts",
    "/blog/rss.xml": "the feed of the published posts",
    "/dashboard/start": "only ever leads to another page",
  };
  const answers = [...files("route.ts"), ...files("route.tsx")].map((file) => [pathOf(file), file]);

  it.each(answers)("%s is closed in robots.txt or answers noindex", (path, file) => {
    if (path.startsWith("/api/") || path in open) return;
    if (/^export \{ GET, OPTIONS \} from "\.\/api\/mcp\/route";$/m.test(read(file))) return; // The same page twice.
    // Each reply carries the header, or takes it from the one shared place.
    const source = read(file).replace(/^const COMMON = .*"X-Robots-Tag": "noindex.*$/m, "");
    const replies = source.match(/new Response\(/g)?.length ?? 0;
    const closed = source.match(/"X-Robots-Tag": "noindex|\.\.\.COMMON\b|headers: (?:\{ \.\.\.)?PUBLIC\b/g)?.length ?? 0;
    expect(replies).toBeGreaterThan(0);
    expect(closed).toBeGreaterThanOrEqual(replies);
  });

  it("has the header in the shared place of the sign-in pages", () => {
    expect(PUBLIC["X-Robots-Tag"]).toBe("noindex");
  });

  it("knows each exception", () => {
    for (const path of Object.keys(open)) expect(answers.map(([route]) => route)).toContain(path);
    expect(read("app/dashboard/start/route.ts")).not.toContain("new Response(");
  });

  it("says noindex in the pages for visitors too", () => {
    const image = imageHtml("id", { title: "Poster", width: 10, height: 10, code: "poster" } as Parameters<typeof imageHtml>[1]);
    for (const html of [visitorPage("Title", "Text"), image]) {
      expect(html).toMatch(/<meta name="robots" content="noindex/);
      expect(html).not.toMatch(/rel="canonical"/);
    }
  });

  it("keeps the shared setting closed", () => expect(hiddenPage.robots).toEqual({ index: false, follow: false }));

  it("leaves the dashboard, admin, sign-in and short links out of the sitemap", () => {
    for (const { url } of sitemap()) {
      expect(new URL(url).pathname).toMatch(/^\/(?:|report|privacy|terms|blog(?:\/[a-z0-9-]+)?|docs(?:\/mcp)?(?:\/[a-z0-9-]+)?)$/);
    }
  });
});

describe("sitemap and robots", () => {
  it("lists every public page once, on the address from the settings, with a real date", () => {
    const entries = sitemap();
    const open = all.filter(({ kind }) => kind !== "blog" || hasBlog()).map(({ path }) => `https://tap.example${path}`);
    expect(entries.map(({ url }) => url).slice(0, open.length)).toEqual(open);
    for (const { url } of entries.slice(open.length)) expect(url).toMatch(/^https:\/\/tap\.example\/blog\/[a-z0-9-]+$/);
    for (const { lastModified } of entries) {
      expect(lastModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Date.parse(String(lastModified))).toBeLessThanOrEqual(Date.now() + 86_400_000);
    }
  });

  it("writes dates the same in every time zone", () => {
    expect(readableDate("2026-12-28")).toBe("December 28, 2026");
    expect(readableDate("2027-01-01")).toBe("January 1, 2027");
  });

  it("closes only addresses for programs, so that noindex can be read everywhere else", () => {
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/__clerk/"] },
      sitemap: "https://tap.example/sitemap.xml",
    });
  });

  it("uses the preview's own address on a preview", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_BRANCH_URL", "branch.example");
    expect(absolute("/terms")).toBe("https://branch.example/terms");
  });
});

describe("addresses that were public before", () => {
  it("keeps every guide where it was", () => {
    for (const path of [
      "/docs/mcp",
      "/docs/track-qr-code-scans",
      "/docs/change-qr-code-link",
      "/docs/password-and-expiring-links",
      "/docs/how-clicks-are-counted",
      "/docs/bitly-alternative",
    ])
      expect(all.map((page) => page.path)).toContain(path);
  });
});

describe("page descriptions", () => {
  it("has a title, description and canonical for each page, and none twice", () => {
    for (const key of ["path", "title", "description"] as const) expect(new Set(all.map((page) => page[key])).size).toBe(all.length);
    for (const page of all) {
      expect(page.description.length).toBeGreaterThan(50);
      expect(page.description.length).toBeLessThanOrEqual(160);
      const metadata = pageMetadata(page);
      expect(metadata.alternates?.canonical).toBe(page.path);
      expect(metadata.openGraph).toMatchObject({ url: page.path, title: page.title, description: page.description });
      if (page.kind !== "home") {
        expect(metadata.openGraph?.images).toEqual([expect.objectContaining({ url: shareImage(page), width: 1200, height: 630 })]);
      } else {
        expect(files("opengraph-image.png").map(pathOf)).toContain(page.path);
        expect(files("opengraph-image.alt.txt").map(pathOf)).toContain(page.path);
      }
    }
  });

  it("keeps guides together, each with a page and an image of its own", () => {
    const guides = [...pagesOf("guide"), ...pagesOf("app")];
    expect(guides.length).toBeGreaterThan(0);
    expect(new Set(drawnPages.map(shareImage)).size).toBe(drawnPages.length);
    for (const guide of guides) {
      expect(guide.path).toMatch(guide.kind === "app" ? /^\/docs\/mcp\/[a-z0-9-]+$/ : /^\/docs\/[a-z0-9-]+$/);
      expect(guide.title.length).toBeLessThanOrEqual(60);
      expect(read(`app${guide.path}/page.tsx`)).toMatch(/<(?:DocsPage|AppGuide)\s+page=\{pages\.\w+\}/);
    }
  });

  it("promises nothing that is not there yet", () => {
    for (const { path } of [...pagesOf("guide"), ...pagesOf("app")]) expect(read(`app${path}/page.tsx`)).not.toMatch(/coming soon|open[- ]source/i);
  });
});

describe("previews", () => {
  const headerOnEveryPage = async () => {
    vi.resetModules();
    const { default: config } = await import("@/next.config");
    const rules = await config.headers?.();
    return rules?.find(({ source }) => source === "/:path*")?.headers.find(({ key }) => key === "X-Robots-Tag")?.value;
  };

  it("are closed to search engines, and the live site is not", async () => {
    expect(await headerOnEveryPage()).toBeUndefined();
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await headerOnEveryPage()).toBe("noindex");
  });
});

describe("the sign-in service", () => {
  it("is skipped by public pages, so a first visit is not sent to it and back", async () => {
    const clerk = vi.fn();
    vi.doMock("@clerk/nextjs/server", () => ({ clerkMiddleware: () => clerk }));
    vi.doMock("@/lib/admin/access", () => ({ adminEmail: () => null }));
    vi.doMock("@/lib/env", () => ({ env: () => ({ NEXT_PUBLIC_APP_URL: "https://tap.example" }) }));
    const { default: proxy } = await import("@/proxy");
    const { NextRequest: Request } = await import("next/server");
    const visit = (path: string) => {
      clerk.mockClear();
      const request: NextRequest = new Request(`https://tap.example${path}`, { headers: { host: "tap.example" } });
      void proxy(request, {} as Parameters<typeof proxy>[1]);
      return clerk.mock.calls.length > 0;
    };
    for (const { path } of Object.values(pages)) expect([path, visit(path)]).toEqual([path, false]);
    for (const path of ["/dashboard", "/admin", "/sign-in", "/api/links", "/privacy?__clerk_db_jwt=x"])
      expect([path, visit(path)]).toEqual([path, true]);
  });
});

describe("a former address", () => {
  it("passes pages on for good, but lets browsers forget it after an hour", async () => {
    vi.doMock("@clerk/nextjs/server", () => ({ clerkMiddleware: () => () => undefined }));
    vi.doMock("@/lib/admin/access", () => ({ adminEmail: () => null }));
    vi.doMock("@/lib/env", () => ({ env: () => ({ NEXT_PUBLIC_APP_URL: "https://tap.example" }) }));
    const { default: proxy } = await import("@/proxy");
    const { NextRequest: Request } = await import("next/server");
    const request: NextRequest = new Request("https://usetaptrail.vercel.app/privacy?a=1", { headers: { host: "usetaptrail.vercel.app" } });
    const reply = await proxy(request, {} as Parameters<typeof proxy>[1]);
    expect(reply?.status).toBe(308);
    expect(reply?.headers.get("location")).toBe("https://tap.example/privacy?a=1");
    expect(reply?.headers.get("cache-control")).toBe("private, max-age=3600");
  });
});
