import Link from "next/link";
import { Suspense } from "react";
import { GoogleSignIn, GoogleSignInForm } from "@/components/google-sign-in";
import { inlineLink } from "@/components/text-page";
import { Wordmark } from "@/components/wordmark";

type Props = { /** Instead of the usual heading, for a link that waits. */ head?: React.ReactNode; heading: string; intro: string; hint: string; title: string; text: string; example: React.ReactNode; /** Signing up needs Google. */ passkey?: boolean };

export const AuthHead = ({ heading, intro }: Pick<Props, "heading" | "intro">) => (
  <>
    <h1 className="text-3xl font-semibold tracking-tight text-balance">{heading}</h1>
    <p className="mt-2 text-pretty text-muted-foreground">{intro}</p>
  </>
);

/** The way in on one side, and on wide screens a note about the product on the other. */
export function AuthShell({ head, heading, intro, hint, title, text, example, passkey }: Props) {
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      <main id="main" className="flex min-w-0 flex-col px-5 py-4 sm:px-8 sm:py-6">
        <Wordmark />
        <div className="mx-auto flex w-full max-w-[25rem] flex-1 flex-col py-10 text-center max-sm:pt-[14vh] sm:justify-center">
          {head ?? <AuthHead heading={heading} intro={intro} />}
          {/* The same button until the address of the page is known, so nothing moves. */}
          <Suspense fallback={<GoogleSignInForm passkey={passkey} ready={false} />}>
            <GoogleSignIn passkey={passkey} />
          </Suspense>
          <p className="mt-6 text-sm text-pretty text-muted-foreground">{hint}</p>
          <p className="mt-6 border-t pt-6 text-sm text-balance text-muted-foreground">
            By continuing, you agree to the <Link href="/terms" className={inlineLink}>terms of use</Link>. See
            also <Link href="/privacy" className={inlineLink}>Privacy</Link>.
          </p>
        </div>
      </main>
      <aside aria-labelledby="note" className="hidden p-3 lg:flex">
        <div className="relative isolate flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border bg-muted px-10 py-12">
          <div aria-hidden="true" className="grid-lines absolute inset-0 -z-10" />
          <div className="w-full max-w-md">{example}</div>
          <h2 id="note" className="mt-12 max-w-[18ch] text-center text-title font-semibold text-balance">
            {title}
          </h2>
          <p className="mt-4 max-w-[42ch] text-center text-lg text-pretty text-muted-foreground">{text}</p>
        </div>
      </aside>
    </div>
  );
}
