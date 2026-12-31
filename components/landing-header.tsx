import Link from "next/link";
import { Suspense } from "react";
import { MobileMenu } from "@/components/app-nav";
import { GitHubMark } from "@/components/github-mark";
import { HeaderFrame } from "@/components/header-frame";
import { ThemeSwitch } from "@/components/theme-switch";
import { buttonVariants } from "@/components/ui/button";
import { Visitor } from "@/components/visitor";
import { Wordmark } from "@/components/wordmark";
import { hasBlog } from "@/lib/blog/posts";
import { pages } from "@/lib/pages";
import { site } from "@/lib/site";

const links = [
  { href: pages.docs.path, label: "Docs" },
  ...(hasBlog() ? [{ href: pages.blog.path, label: pages.blog.label }] : []),
  { href: site.repo, label: "GitHub" },
];

/** For public pages. It lives apart from the dashboard's header, whose code is much larger. */
export function LandingHeader() {
  return (
    <HeaderFrame>
        <Wordmark />
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
          <a href={pages.docs.path} className={buttonVariants({ variant: "ghost" })}>
            Docs
          </a>
          {hasBlog() ? (
            <a href={pages.blog.path} className={buttonVariants({ variant: "ghost" })}>
              {pages.blog.label}
            </a>
          ) : null}
          <a href={site.repo} className={buttonVariants({ variant: "ghost" })}>
            <GitHubMark />
            GitHub
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <ThemeSwitch />
          <Visitor
            guest={
              <>
                <Link
                  href="/sign-in"
                  prefetch={false}
                  className={buttonVariants({ variant: "ghost", className: "hidden sm:inline-flex" })}
                >
                  Sign in
                </Link>
                <Link href="/sign-up" prefetch={false} className={buttonVariants({ className: "ml-1 hidden min-[22rem]:inline-flex" })}>
                  Sign up
                </Link>
              </>
            }
            member={
              <Link href="/dashboard" prefetch={false} className={buttonVariants({ className: "ml-1" })}>
                Dashboard
              </Link>
            }
          />
          <Suspense>
            <MobileMenu items={links}>
              <Visitor
                guest={
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t px-1 pt-4">
                    <Link href="/sign-in" prefetch={false} className={buttonVariants({ variant: "outline", size: "lg" })}>
                      Sign in
                    </Link>
                    <Link href="/sign-up" prefetch={false} className={buttonVariants({ size: "lg" })}>
                      Sign up
                    </Link>
                  </div>
                }
              />
            </MobileMenu>
          </Suspense>
        </div>
    </HeaderFrame>
  );
}
