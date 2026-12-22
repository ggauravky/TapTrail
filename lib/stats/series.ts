export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

export function parseRange(value: string | string[] | undefined): Range {
  return RANGES.find((range) => String(range) === value) ?? 30;
}

export type Day = { day: string; clicks: number; visitors: number };

/** First day of a range that ends today, in UTC. */
export function rangeStart(today: Date, days: number): Date {
  return new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (days - 1)),
  );
}

/** Days without clicks have no row, so they are filled in as zero. */
export function fillDays(rows: Day[], start: Date, days: number): Day[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(start.getTime() + index * 86_400_000).toISOString().slice(0, 10);
    return byDay.get(day) ?? { day, clicks: 0, visitors: 0 };
  });
}
