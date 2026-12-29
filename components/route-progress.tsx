"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { onRouteStart } from "@/lib/route-start";

/** A page that is ready sooner than this shows no bar, so quick changes don't flash. */
const PATIENCE_MS = 80;

/** A thin bar at the top while the next page is on its way: the answer to a tap on a slow connection. */
export function RouteProgress() {
  const here = `${usePathname()}?${useSearchParams()}`;
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onRouteStart((url) => {
      clearTimeout(timer);
      const to = new URL(url, window.location.href);
      // A link to the page that is open, or one to a place on it, has nothing to wait for.
      if (to.pathname === window.location.pathname && to.search === window.location.search) return;
      timer = setTimeout(() => setWaiting(true), PATIENCE_MS);
    });
    return () => {
      stop();
      clearTimeout(timer);
      setWaiting(false);
    };
  }, [here]);

  return waiting ? (
    <div role="progressbar" aria-label="Loading the next page" className="fixed inset-x-0 top-0 z-60 h-0.75">
      <div className="h-full origin-left animate-advance bg-trail" />
    </div>
  ) : null;
}
