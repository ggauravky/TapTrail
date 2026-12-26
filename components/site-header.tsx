import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { Suspense } from "react";
import { Account } from "@/components/account";
import { AppNav, MobileNav } from "@/components/app-nav";
import { bar, row } from "@/components/header-frame";
import { NewLinkButton } from "@/components/new-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { adminEmail } from "@/lib/admin/access";
import { imagesOn } from "@/lib/images/limits";
import { appHost } from "@/lib/links/short-url";

/** Only admins get this link; /admin checks everyone again. */
async function AdminLink({ className }: { className?: string }) {
  const { userId } = await auth();
  if (!(await adminEmail(userId))) return null;
  return (
    <Link href="/admin" className={buttonVariants({ variant: "ghost", className })}>
      Admin
    </Link>
  );
}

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
            <AdminLink className="hidden md:inline-flex" />
          </Suspense>
          <Suspense>
            <NewLinkButton host={appHost()} images={imagesOn()} className="mr-1" />
          </Suspense>
          <ThemeSwitch />
          <Account />
          <Suspense>
            <MobileNav>
              <Suspense>
                <AdminLink className="mt-3 w-full border-t pt-1" />
              </Suspense>
            </MobileNav>
          </Suspense>
        </div>
      </div>
    </header>
  );
}

export function AdminHeader() {
  return (
    <header className={bar}>
      <div className={row}>
        <Wordmark href="/admin" />
        <span className="rounded-md bg-muted px-2 pt-px text-sm font-semibold text-muted-foreground">Admin</span>
        <div className="ml-2 hidden h-full lg:block">
          <Suspense>
            <AppNav admin />
          </Suspense>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Link
            href="/dashboard"
            className={buttonVariants({ variant: "ghost", className: "hidden sm:inline-flex" })}
          >
            My links
          </Link>
          <ThemeSwitch />
          <Account />
          <Suspense>
            <MobileNav admin>
              <Link
                href="/dashboard"
                className={buttonVariants({ variant: "outline", className: "mt-3 w-full sm:hidden" })}
              >
                My links
              </Link>
            </MobileNav>
          </Suspense>
        </div>
      </div>
    </header>
  );
}
