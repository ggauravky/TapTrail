import { Show } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";
import { Account } from "@/components/account";
import { AppNav, MobileMenu, MobileNav } from "@/components/app-nav";
import { GitHubMark } from "@/components/github-mark";
import { NewLinkButton } from "@/components/new-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { appHost } from "@/lib/links/short-url";
import { site } from "@/lib/site";

const bar =
  "sticky top-0 z-30 border-b bg-background/95 supports-backdrop-filter:bg-background/85 supports-backdrop-filter:backdrop-blur-md";
const row = "mx-auto flex h-16 w-full max-w-7xl items-center gap-2 px-4 sm:px-6 lg:px-8";

export function AppHeader() {
  return (
    <header className={bar}>
      <div className={row}>
        <Wordmark href="/dashboard" />
        <div className="ml-4 hidden h-full md:block">
          <Suspense>
            <AppNav />
          </Suspense>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Suspense>
            <NewLinkButton host={appHost()} className="mr-1" />
          </Suspense>
          <ThemeSwitch />
          <Account />
          <Suspense>
            <MobileNav />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

const sections = [
  { href: "/#features", label: "Features" },
  { href: "/#how", label: "How it works" },
];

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
          <Suspense fallback={<div className="hidden h-11 w-48 sm:block" />}>
            <Show when="signed-out">
              <Link
                href="/sign-in"
                className={buttonVariants({ variant: "ghost", className: "hidden sm:inline-flex" })}
              >
                Sign in
              </Link>
              <Link
                href="/sign-up"
                className={buttonVariants({ className: "ml-1 hidden min-[23rem]:inline-flex" })}
              >
                Get started
              </Link>
            </Show>
            <Show when="signed-in">
              <Link
                href="/dashboard"
                className={buttonVariants({ className: "ml-1" })}
              >
                Dashboard
              </Link>
            </Show>
          </Suspense>
          <Suspense>
            <MobileMenu hideFrom="lg" items={[...sections, { href: site.repo, label: "GitHub" }]}>
              <Show when="signed-out">
                <div className="mt-3 grid grid-cols-2 gap-2 border-t px-1 pt-4">
                  <Link href="/sign-in" className={buttonVariants({ variant: "outline", size: "lg" })}>
                    Sign in
                  </Link>
                  <Link href="/sign-up" className={buttonVariants({ size: "lg" })}>
                    Get started
                  </Link>
                </div>
              </Show>
            </MobileMenu>
          </Suspense>
        </div>
      </div>
    </header>
  );
}
