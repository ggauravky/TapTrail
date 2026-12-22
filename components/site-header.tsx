import { Show, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";

export function SiteHeader({ home = "/" }: { home?: "/" | "/dashboard" }) {
  return (
    <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-5 sm:px-8">
      <Wordmark href={home} />
      <nav aria-label="Account" className="flex items-center gap-1">
        <ThemeToggle />
        <Suspense fallback={<div className="h-11 w-20" />}>
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className={buttonVariants({ variant: "ghost", className: "h-11 px-4" })}
            >
              Sign in
            </Link>
          </Show>
          <Show when="signed-in">
            <div className="flex size-11 items-center justify-center">
              <UserButton />
            </div>
          </Show>
        </Suspense>
      </nav>
    </header>
  );
}
