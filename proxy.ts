import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { adminEmail } from "@/lib/admin/access";
import { env } from "@/lib/env";
import { movedPage } from "@/lib/links/own-hosts";
import { pages } from "@/lib/pages";

// Access is checked beside each resource with requireUserId() or requireAdmin().
// Admin pages are also checked here, because a streamed page has already sent
// status 200 when its own check runs, and other people should get a real 404.
const clerk = clerkMiddleware(
  async (auth, request) => {
    if (!/^\/admin(?:\/|$)/i.test(request.nextUrl.pathname)) return;
    const { userId } = await auth();
    if (await adminEmail(userId)) return;
    // No page has this address, so Next.js shows its normal "not found" page.
    return NextResponse.rewrite(new URL("/not-found/admin", request.url), { status: 404 });
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  const moved = movedPage(request.headers.get("host") ?? "", request.nextUrl, env().NEXT_PUBLIC_APP_URL);
  // Lasting, so search engines carry the old pages over to the new domain. Browsers
  // forget it after an hour, in case the domain has to change back.
  if (moved) return NextResponse.redirect(moved, { status: 308, headers: { "Cache-Control": "private, max-age=3600" } });
  return isPlain(request.nextUrl) ? NextResponse.next() : clerk(request, event);
}

/**
 * Public pages are the same for everyone. Clerk would send a first-time
 * visitor to its own server and back before the page can start to load.
 * Addresses that Clerk itself sends people to still go through it.
 */
const publicPaths = new Set<string>(Object.values(pages).map(({ path }) => path));
const isPlain = ({ pathname, searchParams }: URL) =>
  publicPaths.has(pathname) && ![...searchParams.keys()].some((name) => name.startsWith("__clerk"));

// Only pages that read the session. Short links (/[code]) must never pass
// through Clerk: it would slow redirects and set cookies on visitors. The daily
// job has a secret of its own, and AI assistants bring an API key, which Clerk
// would take for one of its own tokens.
export const config = {
  matcher: [
    "/",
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
