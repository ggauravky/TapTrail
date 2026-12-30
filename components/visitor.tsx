"use client";

import { useSyncExternalStore } from "react";
import { saysSignedIn } from "@/lib/sign-in/paths";

const subscribe = (changed: () => void) => {
  window.addEventListener("focus", changed);
  return () => window.removeEventListener("focus", changed);
};
const signedIn = () => saysSignedIn(document.cookie);

/**
 * Chooses between two buttons on public pages, so these pages are the same for
 * everyone and need no look at the session. It protects nothing: every page
 * behind the buttons checks the session itself.
 */
export function Visitor({ guest, member }: { guest?: React.ReactNode; member?: React.ReactNode }) {
  return useSyncExternalStore(subscribe, signedIn, () => false) ? member : guest;
}
