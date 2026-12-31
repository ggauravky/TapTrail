import { NextResponse, type NextRequest } from "next/server";
import { findPost } from "@/lib/blog/posts";
import { env } from "@/lib/env";
import { movedPage } from "@/lib/links/own-hosts";
import { note } from "@/lib/security/events";
import { flooding, slowDown } from "@/lib/security/flood";
import { usedAlready } from "@/lib/sign-in/errors";
import { HINT_COOKIE, isSessionCookie, safeNext, signInPath, START } from "@/lib/sign-in/paths";

// Access is checked beside each resource with requireUserId() or requireAdmin().
// Admin pages are also checked here, because a streamed page has already sent
// status 200 when its own check runs, and other people should get a real 404.
export default async function proxy(request: NextRequest) {
  if (flooding("pages", request.headers)) return slowDown();
  const { pathname, search, searchParams } = request.nextUrl;
  const moved = movedPage(request.headers.get("host") ?? "", request.nextUrl, env().NEXT_PUBLIC_APP_URL);
  // Lasting, so search engines carry the old pages over to the new domain. Browsers
  // forget it after an hour, in case the domain has to change back.
  if (moved) return NextResponse.redirect(moved, { status: 308, headers: { "Cache-Control": "private, max-age=3600" } });
  // Same reason as for admin pages: a post that is unknown or still a draft should be a real 404.
  const [, slug] = /^\/blog\/([^/.]+)\/?$/.exec(pathname) ?? [];
  if (slug && !findPost(slug)) return NextResponse.rewrite(new URL("/not-found/blog", request.url), { status: 404 });

  const holdsSession = request.cookies.getAll().some(({ name }) => isSessionCookie(name));
  if (/^\/admin(?:\/|$)/i.test(pathname)) {
    if (holdsSession && (await isAdmin(request.headers))) return NextResponse.next();
    note("adminPage");
    // No page has this address, so Next.js shows its normal "not found" page.
    return NextResponse.rewrite(new URL("/not-found/admin", request.url), { status: 404 });
  }
  const reading = request.method === "GET" || request.method === "HEAD";
  if (reading && !holdsSession && /^\/dashboard(?:\/|$)/i.test(pathname)) {
    // The page would send them away too. From here, sign-in knows the way back.
    const reply = away(request, signInPath(pathname + search));
    if (request.cookies.has(HINT_COOKIE)) reply.cookies.delete(HINT_COOKIE);
    return reply;
  }
  // Only a session that the dashboard accepts too leads back there, so the two never pass someone to and fro.
  // An app that sent someone here ("sig") wants them to sign in, even when they already are.
  const error = searchParams.get("error");
  if (reading && holdsSession && (error === null || usedAlready(error)) && /^\/sign-(?:in|up)\/?$/.test(pathname) && !searchParams.has("sig")) {
    if (await isSignedIn(request.headers)) return away(request, safeNext(searchParams.get("next")) ?? START);
  }
  return NextResponse.next();
}

const away = (request: NextRequest, path: string) =>
  NextResponse.redirect(new URL(path, request.url), { headers: { "Cache-Control": "no-store" } });

// Loaded only when needed: public pages pass through here as well and should not wait for it.
async function isAdmin(headers: Headers): Promise<boolean> {
  const [{ userOf }, { adminEmail }] = await Promise.all([import("@/lib/auth"), import("@/lib/admin/access")]);
  const user = await userOf(headers);
  return user !== null && (await adminEmail(user.id)) !== null;
}

async function isSignedIn(headers: Headers): Promise<boolean> {
  const [{ userOf }, { reportError }] = await Promise.all([import("@/lib/auth"), import("@/lib/errors")]);
  try {
    return (await userOf(headers)) !== null;
  } catch (error) {
    // Better the sign-in page than an error page.
    await reportError("Sign-in check", error);
    return false;
  }
}

// Short links (/[code]) must never pass through here: it would slow redirects.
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
  ],
};
