import Link from "next/link";
import { Suspense } from "react";
import { MobileMenu } from "@/components/app-nav";
import { GitHubMark } from "@/components/github-mark";
import { bar, row } from "@/components/header-frame";
import { ThemeSwitch } from "@/components/theme-switch";
import { buttonVariants } from "@/components/ui/button";
import { Visitor } from "@/components/visitor";
import { Wordmark } from "@/components/wordmark";
import { site } from "@/lib/site";

const sections = [
  { href: "/#connect", label: "Ask your AI" },
  { href: "/#features", label: "Features" },
  { href: "/#qr", label: "QR codes" },
  { href: "/#questions", label: "Questions" },
];

/** For public pages. It lives apart from the dashboard's header, whose code is much larger. */
export function LandingHeader() {
  return (
    <header className={bar}>
      <div className={row}>
        <Wordmark />
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
          {sections.map(({ href, label }) => (
            <a key={href} href={href} className={buttonVariants({ variant: "ghost" })}>
              {label}
            </a>
          ))}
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
                <Link href="/sign-up" prefetch={false} className={buttonVariants({ className: "ml-1 hidden min-[23rem]:inline-flex" })}>
                  Get started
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
            <MobileMenu hideFrom="lg" items={[...sections, { href: site.repo, label: "GitHub" }]}>
              <Visitor
                guest={
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t px-1 pt-4">
                    <Link href="/sign-in" prefetch={false} className={buttonVariants({ variant: "outline", size: "lg" })}>
                      Sign in
                    </Link>
                    <Link href="/sign-up" prefetch={false} className={buttonVariants({ size: "lg" })}>
                      Get started
                    </Link>
                  </div>
                }
              />
            </MobileMenu>
          </Suspense>
        </div>
      </div>
    </header>
  );
}
