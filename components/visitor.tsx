"use client";

import { useSyncExternalStore } from "react";

const subscribe = (changed: () => void) => {
  window.addEventListener("focus", changed);
  return () => window.removeEventListener("focus", changed);
};
/** Clerk keeps the time of the last sign-in in this cookie, or 0. It says nothing about who. */
const signedIn = () => /(?:^|;\s*)__client_uat(?:_[^=;]+)?=[1-9]/.test(document.cookie);

/**
 * Chooses between two buttons on public pages, so these pages are the same for
 * everyone and need no answer from Clerk. It protects nothing: every page
 * behind the buttons checks the session itself.
 */
export function Visitor({ guest, member }: { guest?: React.ReactNode; member?: React.ReactNode }) {
  return useSyncExternalStore(subscribe, signedIn, () => false) ? member : guest;
}
