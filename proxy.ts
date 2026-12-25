import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { adminEmail } from "@/lib/admin/access";

// Access is checked beside each resource with requireUserId() or requireAdmin().
// Admin pages are also checked here, because a streamed page has already sent
// status 200 when its own check runs, and other people should get a real 404.
export default clerkMiddleware(
  async (auth, request) => {
    if (!/^\/admin(?:\/|$)/i.test(request.nextUrl.pathname)) return;
    const { userId } = await auth();
    if (await adminEmail(userId)) return;
    // No page has this address, so Next.js shows its normal "not found" page.
    return NextResponse.rewrite(new URL("/not-found/admin", request.url), { status: 404 });
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

// Only pages that read the session. Short links (/[code]) must never pass
// through Clerk: it would slow redirects and set cookies on visitors. The daily
// job has a secret of its own.
export const config = {
  matcher: [
    "/",
    "/admin/:path*",
    "/dashboard/:path*",
    "/privacy",
    "/report",
    "/sign-in/:path*",
    "/sign-up/:path*",
    "/api/((?!cron/).*)",
    "/__clerk/:path*",
  ],
};
