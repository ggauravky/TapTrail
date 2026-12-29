"use client";

import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";

/** How long to wait for the browser check before letting people go on without it. */
const CHECK_TIMEOUT_MS = 6000;
/** The check keeps a slow phone busy, so the form it belongs to is drawn and moved into place first. */
const START_MS = 400;

/** The check that keeps scripts from making links, for every form that makes one. */
export function useBrowserCheck(pending: boolean) {
  const [check, setCheck] = useState<"waiting" | "done" | "blocked">("waiting");
  const turnstile = useRef<TurnstileInstance>(null);
  const { resolvedTheme } = useTheme();
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setStarted(true), START_MS);
    return () => clearTimeout(timer);
  }, []);

  // Ad blockers can stop the check without any error, so it never holds up the
  // form for long. The server allows fewer links without it.
  useEffect(() => {
    if (check !== "waiting" || pending) return;
    const timer = setTimeout(() => setCheck("done"), CHECK_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [check, pending]);

  return {
    waiting: check === "waiting",
    /** Call when the form is sent: its token works once. */
    used: () => setCheck((now) => (now === "blocked" ? now : "waiting")),
    /** Call after the reply, for a new token. */
    reset: () => turnstile.current?.reset(),
    widget: started ? (
      <Turnstile
        ref={turnstile}
        siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""}
        options={{
          action: "create-link",
          size: "flexible",
          appearance: "interaction-only",
          theme: resolvedTheme === "dark" ? "dark" : "light",
        }}
        className={check === "blocked" ? "hidden" : undefined}
        onSuccess={() => setCheck("done")}
        onError={() => setCheck("blocked")}
      />
    ) : null,
  };
}
