"use client";

import { UserButton } from "@clerk/nextjs";
import { useSyncExternalStore } from "react";

const never = () => () => {};

/** Clerk draws its button only in the browser, so the server leaves an empty space for it. */
export function Account() {
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  return (
    <div className="flex size-11 shrink-0 items-center justify-center">
      {inBrowser ? <UserButton /> : null}
    </div>
  );
}
