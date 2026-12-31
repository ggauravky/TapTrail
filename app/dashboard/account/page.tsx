import type { Metadata } from "next";
import { Suspense } from "react";
import { DeleteAccount, SignOutButtons } from "@/components/account-actions";
import { Initial } from "@/components/initial";
import { PageHead } from "@/components/page-head";
import { Passkeys } from "@/components/passkeys";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listPasskeys } from "@/lib/sign-in/passkey-list";

export const metadata: Metadata = { title: "Account" };

const day = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });

const Part = ({ title, text, children }: { title: string; text: string; children: React.ReactNode }) => (
  <section className="p-5 sm:p-6">
    <h2 className="text-lg font-semibold">{title}</h2>
    <p className="mt-1 mb-4 max-w-[60ch] text-pretty text-muted-foreground">{text}</p>
    {children}
  </section>
);

async function Details() {
  const { id, name, email, joined } = await requireUser();
  const passkeys = await listPasskeys(id);
  return (
    <div className="divide-y rounded-2xl border bg-card">
      <div className="flex items-center gap-4 p-5 sm:p-6">
        <Initial name={name} email={email} className="size-12 text-xl" />
        <div className="min-w-0">
          {name ? <p className="font-semibold break-words">{name}</p> : null}
          <p className="wrap-anywhere">{email}</p>
          <p className="text-sm text-muted-foreground">Joined on {day.format(joined)}</p>
        </div>
      </div>
      <Part
        title="Passkeys"
        text="Sign in with your fingerprint, face or screen lock instead of opening Google. The passkey stays on your device or in your password manager. Google goes on working too."
      >
        <Passkeys passkeys={passkeys} />
      </Part>
      <Part title="Sign out" text="Signing out of TapTrail does not sign you out of Google. Your passkeys stay on your account.">
        <SignOutButtons />
      </Part>
      <Part
        title="Delete account"
        text="Your links and QR codes stop working at once, and the names stay taken, so nobody else can use them. If you sign up again, you start with an empty account."
      >
        <DeleteAccount email={email} passkey={passkeys.length > 0} />
      </Part>
    </div>
  );
}

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title="Account" />
      <Suspense
        fallback={
          <div role="status">
            <span className="sr-only">Loading</span>
            <Skeleton className="h-[42rem] w-full rounded-2xl" />
          </div>
        }
      >
        <Details />
      </Suspense>
    </div>
  );
}
