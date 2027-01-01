import Link from "next/link";
import { Suspense } from "react";
import { Account, AccountSpace } from "@/components/account";
import { AppNav, MobileNav, Tabs } from "@/components/app-nav";
import { HeaderFrame } from "@/components/header-frame";
import { NewLinkButton, NewLinkPlaceholder } from "@/components/new-link";
import { SpaceMenu, SpaceWatch } from "@/components/space-menu";
import { ThemeSwitch } from "@/components/theme-switch";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { adminEmail } from "@/lib/admin/access";
import { currentUserId } from "@/lib/auth";
import { imagesOn } from "@/lib/images/limits";
import { appHost } from "@/lib/links/short-url";
import { myTeams } from "@/lib/teams/queries";
import { PERSONAL } from "@/lib/teams/shown";
import { canEdit, currentSpace } from "@/lib/teams/space";

/** Only admins get this link; /admin checks everyone again. */
async function AdminLink({ className }: { className?: string }) {
  if (!(await adminEmail(await currentUserId()))) return null;
  return (
    <Link href="/admin" className={buttonVariants({ variant: "ghost", className })}>
      Admin
    </Link>
  );
}

/** Viewers of a team make no links there. */
async function NewLink() {
  const space = await currentSpace();
  return space && canEdit(space) ? <NewLinkButton host={appHost()} images={imagesOn()} className="mr-1" /> : null;
}

/** Only people with a team see where they are and can switch. */
async function Spaces() {
  const userId = await currentUserId();
  if (!userId) return null;
  const [space, teams] = await Promise.all([currentSpace(), myTeams(userId)]);
  const shown = space?.team?.id ?? PERSONAL;
  return (
    <>
      <SpaceWatch shown={shown} />
      {teams.length > 0 ? <SpaceMenu shown={shown} teams={teams.map(({ id, name }) => ({ id, name }))} /> : null}
    </>
  );
}

export function AppHeader() {
  return (
    <HeaderFrame>
        <Wordmark href="/dashboard" />
        <Suspense>
          <Spaces />
        </Suspense>
        <div className="ml-3 hidden h-full xl:block">
          <Suspense fallback={<Tabs />}>
            <AppNav />
          </Suspense>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Suspense>
            <AdminLink className="hidden xl:inline-flex" />
          </Suspense>
          <Suspense fallback={<NewLinkPlaceholder className="mr-1" />}>
            <NewLink />
          </Suspense>
          <ThemeSwitch />
          <Suspense fallback={<AccountSpace />}>
            <Account />
          </Suspense>
          <Suspense fallback={<span className="size-11 xl:hidden" />}>
            <MobileNav>
              <Suspense>
                <AdminLink className="mt-3 w-full border-t pt-1" />
              </Suspense>
            </MobileNav>
          </Suspense>
        </div>
    </HeaderFrame>
  );
}

export function AdminHeader() {
  return (
    <HeaderFrame>
        <Wordmark href="/admin" />
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-sm font-semibold text-muted-foreground">Admin</span>
        <div className="ml-2 hidden h-full xl:block">
          <Suspense fallback={<Tabs admin />}>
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
          <Suspense fallback={<AccountSpace />}>
            <Account />
          </Suspense>
          <Suspense fallback={<span className="size-11 xl:hidden" />}>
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
    </HeaderFrame>
  );
}
