"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { captureError } from "@/lib/sentry/browser";
import { problemPath, saysSignedIn, visitSignIn } from "@/lib/sign-in-loop";

const KEY = "sign-in-visits";
const useEarly = typeof window === "undefined" ? useEffect : useLayoutEffect;

const visits = {
  read: () => {
    try {
      return sessionStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  write: (value: string) => {
    try {
      sessionStorage.setItem(KEY, value);
    } catch {
      // Storage is off or full. The browser's own limit is all that is left.
    }
  },
};

/** Around Clerk's sign-in form: every loop comes past here. lib/sign-in-loop.ts says why. */
export function LoopStop({ children }: { children: React.ReactNode }) {
  const [stopped, setStopped] = useState(false);
  useEarly(() => {
    // Someone who is signing in passes here once for every step. Only a browser that holds a session is sent away again.
    if (!saysSignedIn(document.cookie)) return;
    const now = visitSignIn(visits.read(), Date.now());
    visits.write(now.looping ? "" : now.visits);
    if (!now.looping) return;
    // Clerk's form must be gone before it can send the browser away once more.
    setStopped(true);
    window.location.replace(problemPath);
  }, []);
  return stopped ? null : children;
}

/** A whole page on purpose: only that lets Clerk look at the session again. */
const load = (path: string) => window.location.assign(path);

const forget = /^__(?:session|client_uat|clerk_db_jwt|refresh)/;

/** Signs this browser out without asking Clerk, whose answer may be what is wrong. */
function signOutHere() {
  for (const cookie of document.cookie.split("; ")) {
    const name = cookie.slice(0, cookie.indexOf("="));
    if (!forget.test(name)) continue;
    for (const domain of ["", `; domain=${window.location.hostname}`]) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
}

export function LoopActions() {
  useEffect(() => captureError(new Error("A sign-in loop was stopped")), []);
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <Button onClick={() => load("/dashboard")}>Try again</Button>
      <Button
        variant="outline"
        onClick={() => {
          signOutHere();
          load("/sign-in");
        }}
      >
        Sign in again
      </Button>
    </div>
  );
}
