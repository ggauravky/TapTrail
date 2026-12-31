"use client";

import { LoaderCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useFormStatus } from "react-dom";
import { GoogleMark } from "@/components/google-mark";
import { PasskeyButton } from "@/components/passkey-sign-in";
import { Button } from "@/components/ui/button";
import { startSignIn } from "@/lib/sign-in/actions";
import { appQuery } from "@/lib/sign-in/app-query";
import { signInError } from "@/lib/sign-in/errors";
import { cn } from "cn";

/** The button of a form that calls startSignIn. It stays focusable while Google opens, and keeps its size. */
export function GoogleButton({ label = "Continue with Google", className }: { label?: string; className?: string }) {
  const { pending } = useFormStatus();
  useEffect(() => {
    // Coming back from Google with the back button shows the page as it was left, still waiting.
    const again = (event: PageTransitionEvent) => event.persisted && window.location.reload();
    window.addEventListener("pageshow", again);
    return () => window.removeEventListener("pageshow", again);
  }, []);
  return (
    <Button
      type="submit"
      variant="outline"
      aria-disabled={pending}
      onClick={(event) => pending && event.preventDefault()}
      className={cn("gap-3 border-foreground/20 aria-disabled:cursor-progress", className)}
    >
      {pending ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> : <GoogleMark className="size-5" />}
      <span aria-live="polite">{pending ? "Opening Google…" : label}</span>
    </Button>
  );
}

export function GoogleSignInForm({ next, app, error, passkey, ready = true }: { next?: string | null; app?: string | null; error?: string | null; passkey?: boolean; ready?: boolean }) {
  return (
    <div className="mt-8">
      <form action={startSignIn}>
        {error ? (
          <p role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-left text-sm text-pretty">
            {error}
          </p>
        ) : null}
        {next ? <input type="hidden" name="next" value={next} /> : null}
        {app ? <input type="hidden" name="app" value={app} /> : null}
        <GoogleButton className="h-12 w-full text-base sm:h-12" />
      </form>
      {passkey ? (
        <div className="mt-3">
          <PasskeyButton next={next} app={app} ready={ready} className="h-12 w-full text-base sm:h-12" />
        </div>
      ) : null}
    </div>
  );
}

export function GoogleSignIn({ passkey }: { passkey?: boolean }) {
  const search = useSearchParams();
  return <GoogleSignInForm passkey={passkey} next={search.get("next")} app={appQuery(new URLSearchParams(search))} error={signInError(search.get("error"))} />;
}
