import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { adminEmail } from "@/lib/admin/access";
import { findPost } from "@/lib/blog/posts";
import { env } from "@/lib/env";
import { movedPage } from "@/lib/links/own-hosts";
import { pages } from "@/lib/pages";
import { inBackground, keepCount, problemPath, saysSignedIn } from "@/lib/sign-in-loop";

// Access is checked beside each resource with requireUserId() or requireAdmin().
// Admin pages are also checked here, because a streamed page has already sent
// status 200 when its own check runs, and other people should get a real 404.
const clerk = clerkMiddleware(
  async (auth, request) => {
    if (needsWholePage(request) && !(await auth()).userId) {
      // Not an answer the router can use, so it loads the whole page and Clerk can renew the session.
      return new NextResponse(null, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    if (!/^\/admin(?:\/|$)/i.test(request.nextUrl.pathname)) return;
    const { userId } = await auth();
    if (await adminEmail(userId)) return;
    // No page has this address, so Next.js shows its normal "not found" page.
    return NextResponse.rewrite(new URL("/not-found/admin", request.url), { status: 404 });
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

/** The browser holds a session, but its token may have run out. lib/sign-in-loop.ts has the whole story. */
const needsWholePage = ({ method, nextUrl, headers }: NextRequest) =>
  method === "GET" &&
  /^\/(?:admin|dashboard)(?:\/|$)/i.test(nextUrl.pathname) &&
  inBackground(headers) &&
  saysSignedIn(headers.get("cookie") ?? "");

export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  const moved = movedPage(request.headers.get("host") ?? "", request.nextUrl, env().NEXT_PUBLIC_APP_URL);
  // Lasting, so search engines carry the old pages over to the new domain. Browsers
  // forget it after an hour, in case the domain has to change back.
  if (moved) return NextResponse.redirect(moved, { status: 308, headers: { "Cache-Control": "private, max-age=3600" } });
  // Same reason as for admin pages: a post that is unknown or still a draft should be a real 404.
  const [, slug] = /^\/blog\/([^/.]+)\/?$/.exec(request.nextUrl.pathname) ?? [];
  if (slug && !findPost(slug)) return NextResponse.rewrite(new URL("/not-found/blog", request.url), { status: 404 });
  if (isPlain(request.nextUrl)) return NextResponse.next();
  // Clerk set a cookie on the way out. Coming back without any means that the browser keeps none.
  const { searchParams } = request.nextUrl;
  if (request.cookies.size === 0 && [...searchParams.keys()].some((name) => name.startsWith("__clerk_handshake"))) {
    return NextResponse.redirect(new URL(problemPath, request.url));
  }
  const reply = await clerk(request, event);
  const cookies = reply?.headers.getSetCookie() ?? [];
  if (reply && cookies.some((cookie) => keepCount(cookie) !== cookie)) {
    reply.headers.delete("set-cookie");
    for (const cookie of cookies) reply.headers.append("set-cookie", keepCount(cookie));
  }
  return reply;
}

/**
 * Public pages are the same for everyone. Clerk would send a first-time
 * visitor to its own server and back before the page can start to load.
 * Addresses that Clerk itself sends people to still go through it.
 */
const publicPaths = new Set<string>([problemPath, ...Object.values(pages).map(({ path }) => path)]);
const isPlain = ({ pathname, searchParams }: URL) =>
  (publicPaths.has(pathname) || /^\/(?:docs|blog)\//.test(pathname)) && ![...searchParams.keys()].some((name) => name.startsWith("__clerk"));

// Only pages that read the session. Short links (/[code]) must never pass
// through Clerk: it would slow redirects and set cookies on visitors. The daily
// job has a secret of its own, and AI assistants bring an API key, which Clerk
// would take for one of its own tokens.
export const config = {
  matcher: [
    "/",
    "/blog/:path*",
    "/admin/:path*",
    "/dashboard/:path*",
    "/docs/:path*",
    "/privacy",
    "/report",
    "/sign-in/:path*",
    "/sign-up/:path*",
    "/terms",
    "/api/((?!cron/|mcp$).*)",
    "/__clerk/:path*",
  ],
};
