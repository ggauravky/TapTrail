"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};
const options = { dateStyle: "medium", timeStyle: "short" } as const;

/** The same text on the server and at first, then in the reader's own zone. */
const useLocal = (local: () => string, server: () => string) => useSyncExternalStore(never, local, server);

/** A time in the reader's own zone. The server does not know it, so UTC comes first. */
export function LocalTime({ iso }: { iso: string }) {
  const text = useLocal(
    () => new Intl.DateTimeFormat("en", options).format(new Date(iso)),
    () => `${new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" }).format(new Date(iso))} UTC`,
  );
  return <time dateTime={iso}>{text}</time>;
}

const dateIn = (timeZone?: string) => new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone });

export function LocalDate({ iso }: { iso: string }) {
  const text = useLocal(
    () => dateIn().format(new Date(iso)),
    () => dateIn("UTC").format(new Date(iso)),
  );
  return <time dateTime={iso}>{text}</time>;
}

/** Totals are kept per UTC day, so this says when such a day begins for the reader. */
export function DayStart() {
  return useLocal(
    () => {
      const midnight = new Date();
      if (midnight.getTimezoneOffset() === 0) return "Days run from midnight to midnight UTC.";
      midnight.setUTCHours(0, 0, 0, 0);
      const time = new Intl.DateTimeFormat("en", { timeStyle: "short" }).format(midnight);
      return `Days are in UTC. A new one starts at ${time} your time.`;
    },
    () => "Days run from midnight to midnight UTC.",
  );
}
