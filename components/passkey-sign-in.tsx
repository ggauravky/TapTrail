"use client";

import { startAuthentication } from "@simplewebauthn/browser";
import { KeyRound, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/answer";
import { finishPasskeySignIn, startPasskeySignIn } from "@/lib/sign-in/passkey-actions";
import { passkeyProblems, stopped, type PasskeyProblem } from "@/lib/sign-in/passkeys";
import { cn } from "cn";

const CANCELLED = "No passkey was used. If you have not added one yet, continue with Google and add it on the Account page.";
const say = (problem: PasskeyProblem) => passkeyProblems[problem === "again" ? "failed" : problem];

/** Signs in with a passkey. Until the address of the page is known, it waits (`ready`) at its full size. */
export function PasskeyButton({ next = null, app = null, ready = true, className }: { next?: string | null; app?: string | null; ready?: boolean; className?: string }) {
  const [waiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    // Coming back with the back button shows the page as it was left, still waiting.
    const again = (event: PageTransitionEvent) => event.persisted && setWaiting(false);
    window.addEventListener("pageshow", again);
    return () => window.removeEventListener("pageshow", again);
  }, []);

  /** The page to open, or what to say. */
  async function signIn(): Promise<{ url: string } | { message: string }> {
    const started = await answer(startPasskeySignIn());
    if ("message" in started) return started;
    if ("problem" in started) return { message: say(started.problem) };
    let given;
    try {
      given = await startAuthentication({ optionsJSON: started.options });
    } catch (error) {
      return { message: stopped(error) ?? CANCELLED };
    }
    const done = await answer(finishPasskeySignIn(given, { next, app }));
    if ("problem" in done) return { message: say(done.problem) };
    return done;
  }

  async function press() {
    if (waiting) return;
    setWaiting(true);
    setProblem(null);
    const reply = await signIn();
    // Keeps waiting while the next page loads. A whole load, so nothing of the signed-out page stays.
    if ("url" in reply) return window.location.assign(reply.url);
    setProblem(reply.message);
    setWaiting(false);
  }

  return (
    <>
      <Button
        variant="outline"
        disabled={!ready}
        aria-disabled={waiting}
        onClick={press}
        className={cn("gap-3 border-foreground/20 aria-disabled:cursor-progress disabled:opacity-100", className)}
      >
        {waiting ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> : <KeyRound aria-hidden="true" className="size-5" />}
        <span aria-live="polite">{waiting ? "Waiting for your passkey…" : "Sign in with passkey"}</span>
      </Button>
      {problem ? (
        <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-left text-sm text-pretty">
          {problem}
        </p>
      ) : null}
    </>
  );
}
