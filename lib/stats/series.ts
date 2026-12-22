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

export type Bar = { from: string; to: string; clicks: number; visitors: number };

/** One bar per day, or per week once days would be too thin to read. */
export function toBars(series: Day[]): Bar[] {
  const size = series.length > 31 ? 7 : 1;
  const bars: Bar[] = [];
  // Counted back from today, so only the oldest bar can be a short week.
  for (let end = series.length; end > 0; end -= size) {
    const days = series.slice(Math.max(0, end - size), end);
    bars.unshift({
      from: days[0].day,
      to: days[days.length - 1].day,
      clicks: days.reduce((sum, day) => sum + day.clicks, 0),
      visitors: days.reduce((sum, day) => sum + day.visitors, 0),
    });
  }
  return bars;
}

/** Whole-number gridlines from zero to just above the highest value. */
export function axisTicks(highest: number): number[] {
  const target = Math.max(highest, 3) / 3;
  const power = 10 ** Math.floor(Math.log10(target));
  const step = Math.max(1, [1, 2, 5, 10].map((n) => n * power).find((n) => n >= target) ?? target);
  const count = Math.ceil(Math.max(highest, 3) / step);
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

/** Percent change, or null when there is nothing to compare with. */
export function change(now: number, before: number): number | null {
  return before === 0 ? null : Math.round(((now - before) / before) * 100);
}
