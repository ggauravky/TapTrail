"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/** The same text on the server and at first, then in the reader's own zone. */
const useLocal = (local: () => string, server: () => string) => useSyncExternalStore(never, local, server);

const formats = {
  time: { dateStyle: "medium", timeStyle: "short" },
  date: { dateStyle: "medium" },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

/**
 * The server does not know the reader's zone. Its own guess only keeps the place,
 * unseen, so no wrong time shows and the lines around it do not move.
 */
function Local({ iso, as }: { iso: string; as: keyof typeof formats }) {
  const inZone = (timeZone?: string) => new Intl.DateTimeFormat("en", { ...formats[as], timeZone }).format(new Date(iso));
  const text = useLocal(() => inZone(), () => inZone("UTC"));
  const known = useSyncExternalStore(never, () => true, () => false);
  return (
    <time dateTime={iso} className={known ? undefined : "opacity-0"}>
      {text}
    </time>
  );
}

export const LocalTime = ({ iso }: { iso: string }) => <Local iso={iso} as="time" />;
export const LocalDate = ({ iso }: { iso: string }) => <Local iso={iso} as="date" />;

const utcDays = "Days are in UTC. A new one starts at 12:00 AM UTC time.";

/** Totals are kept per UTC day, so this says when such a day begins for the reader. Both texts take the same room. */
export function DayStart() {
  return useLocal(
    () => {
      const midnight = new Date();
      if (midnight.getTimezoneOffset() === 0) return utcDays;
      midnight.setUTCHours(0, 0, 0, 0);
      const time = new Intl.DateTimeFormat("en", { timeStyle: "short" }).format(midnight);
      return `Days are in UTC. A new one starts at ${time} your time.`;
    },
    () => utcDays,
  );
}
