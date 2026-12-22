import { clerkMiddleware } from "@clerk/nextjs/server";

// Access is checked beside each resource with requireUserId(), not here.
export default clerkMiddleware({ signInUrl: "/sign-in", signUpUrl: "/sign-up" });

// Only pages that read the session. Short links (/[code]) must never pass
// through Clerk: it would slow redirects and set cookies on visitors.
export const config = {
  matcher: [
    "/",
    "/dashboard/:path*",
    "/sign-in/:path*",
    "/sign-up/:path*",
    "/api/:path*",
    "/__clerk/:path*",
  ],
};
