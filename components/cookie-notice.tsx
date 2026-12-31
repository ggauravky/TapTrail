"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";

const KEY = "cookie-notice";
let closed = false;
const watchers = new Set<() => void>();

const subscribe = (changed: () => void) => {
  watchers.add(changed);
  // Closed in another tab.
  window.addEventListener("storage", changed);
  return () => {
    watchers.delete(changed);
    window.removeEventListener("storage", changed);
  };
};

/** A browser that forbids storage throws. The notice then stays closed until the next full load. */
const seen = () => {
  try {
    return closed || localStorage.getItem(KEY) !== null;
  } catch {
    return closed;
  }
};

const close = () => {
  closed = true;
  try {
    localStorage.setItem(KEY, "seen");
  } catch {}
  for (const changed of watchers) changed();
};

/** Here people decide what an app may do, and nothing may cover that. */
const quiet = ["/sign-in/allow", "/sign-in/blocked"];

/**
 * Says which cookies there are. It offers no choice, because every one of them is needed:
 * see "Cookies and browser storage" on the privacy page. Add a cookie that is not needed,
 * and this must become a real question. Short links never load it.
 */
export function CookieNotice() {
  const hidden = useSyncExternalStore(subscribe, seen, () => true);
  const path = usePathname();
  if (hidden || quiet.includes(path)) return null;
  return (
    <aside
      aria-label="Cookies"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 rounded-2xl border bg-popover p-4 text-popover-foreground shadow-float transition-opacity duration-250 ease-out-soft sm:right-auto sm:left-4 sm:w-88 print:hidden starting:opacity-0"
    >
      <p className="text-[0.9375rem] leading-snug text-pretty">
        TapTrail only uses cookies it needs, such as the one that keeps you signed in. None are for ads.
      </p>
      <div className="mt-3 flex gap-2">
        <Button onClick={close}>Got it</Button>
        <Link href="/privacy#cookies-and-browser-storage" prefetch={false} className={buttonVariants({ variant: "ghost" })}>
          Learn more
        </Link>
      </div>
    </aside>
  );
}
