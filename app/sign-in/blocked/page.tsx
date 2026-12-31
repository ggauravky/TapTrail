import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DeleteAccount, SignOutButtons } from "@/components/account-actions";
import { inlineLink } from "@/components/text-page";
import { Skeleton } from "@/components/ui/skeleton";
import { Wordmark } from "@/components/wordmark";
import { visitor } from "@/lib/auth";
import { hiddenPage } from "@/lib/pages";
import { listPasskeys } from "@/lib/sign-in/passkey-list";

export const metadata: Metadata = { title: "Account blocked", ...hiddenPage };

const words = {
  blocked: {
    title: "TapTrail blocked this account",
    text: "Your links, QR codes, API keys and connected apps do not work, and you cannot open the dashboard. You can still delete the account.",
    more: "Deleting it erases your name, email address, Google account ID and passkeys. The names of your links stay taken.",
  },
  deleted: {
    title: "This account is not fully deleted yet",
    text: "You asked TapTrail to delete it, and something stopped halfway. Your links no longer work.",
    more: "Delete it once more to finish. That erases your name, email address, Google account ID and passkeys.",
  },
};

/** All that a blocked person can reach. Everyone else is sent to where they belong, so this page can never be part of a loop. */
async function Closed() {
  const user = await visitor();
  if (!user) redirect("/sign-in");
  if (!user.closed) redirect("/dashboard");
  const { title, text, more } = words[user.closed];
  const passkeys = await listPasskeys(user.id);
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
      <p className="mt-3 text-pretty text-muted-foreground">{text}</p>
      <p className="mt-6 text-sm text-muted-foreground">
        Signed in as <span className="font-medium wrap-anywhere text-foreground">{user.email}</span>
      </p>
      <section className="mt-6 rounded-2xl border bg-card p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Delete account</h2>
        <p className="mt-1 mb-4 text-pretty text-muted-foreground">{more}</p>
        <DeleteAccount email={user.email} passkey={passkeys.length > 0} />
      </section>
      <div className="mt-6">
        <SignOutButtons />
      </div>
      <p className="mt-6 text-sm text-pretty text-muted-foreground">
        If you think this is a mistake, the <Link href="/terms" className={inlineLink}>terms of use</Link> say how to tell us.
      </p>
    </>
  );
}

export default function ClosedPage() {
  return (
    <main id="main" className="flex flex-1 flex-col px-5 py-4 sm:px-8 sm:py-6">
      <Wordmark />
      <div className="mx-auto flex w-full max-w-[32rem] flex-1 flex-col py-10 sm:justify-center">
        <Suspense
          fallback={
            <div role="status">
              <span className="sr-only">Loading</span>
              <Skeleton className="h-9 w-4/5" />
              <Skeleton className="mt-3 h-18 w-full" />
              <Skeleton className="mt-16 h-44 w-full rounded-2xl" />
            </div>
          }
        >
          <Closed />
        </Suspense>
      </div>
    </main>
  );
}
