"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};
const options = { dateStyle: "medium", timeStyle: "short" } as const;

/** A time in the reader's own zone. The server does not know it, so UTC comes first. */
export function LocalTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    never,
    () => new Intl.DateTimeFormat("en", options).format(new Date(iso)),
    () => `${new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" }).format(new Date(iso))} UTC`,
  );
  return <time dateTime={iso}>{text}</time>;
}
