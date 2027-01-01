import type { Metadata } from "next";
import { Suspense } from "react";
import { ClicksExample } from "@/components/auth-examples";
import { AuthHead, AuthShell } from "@/components/auth-shell";
import { readPending } from "@/lib/landing/pending";
import { hiddenPage } from "@/lib/pages";
import { PENDING_PAGE } from "@/lib/sign-in/paths";

export const metadata: Metadata = { title: "Sign in", ...hiddenPage };

const usual = { heading: "Sign in to TapTrail", intro: "Use your Google account, or a passkey you added before." };

/** Only on the way to the popup: signing in for something else does not make the link. */
async function Head({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const waits = (await searchParams).next === PENDING_PAGE;
  const pending = waits ? await readPending() : null;
  if (!pending) return <AuthHead {...usual} />;
  return (
    <>
      <AuthHead heading="Your short link is almost ready" intro="Sign in to save it to your account." />
      <p className="mt-6 -mb-2 truncate rounded-xl border bg-muted px-4 py-3">
        <span className="sr-only">Your long link: </span>
        {pending.address}
      </p>
    </>
  );
}

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <AuthShell
      {...usual}
      head={
        <Suspense fallback={<AuthHead {...usual} />}>
          <Head searchParams={searchParams} />
        </Suspense>
      }
      hint="New here? Continue with Google, and your account is made. If you used an email code before, choose the Google account with that address, and your links are there."
      title="See how often your links are opened"
      text="Every short link keeps count of its visits, and leaves out bots and previews."
      example={<ClicksExample />}
      passkey
    />
  );
}
