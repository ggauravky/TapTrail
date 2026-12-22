/**
 * Spreadsheets run cells that start with these characters as formulas, also
 * after spaces or in their full-width forms. A leading ' makes them plain text.
 */
const FORMULA = /^[\s\u00a0\ufeff]*[=+\-@\uff1d\uff0b\uff0d\uff20]|^[\t\r\n]/;

export function csvCell(value: string | null): string {
  const text = value ?? "";
  return `"${(FORMULA.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

export const csvRow = (values: (string | null)[]) => `${values.map(csvCell).join(",")}\r\n`;

const DAY = 86_400_000;

function parseDay(text: string | null): Date | null {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const day = new Date(`${text}T00:00:00Z`);
  // JavaScript turns 31 February into 3 March; that is a typo, not a date.
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(text) ? day : null;
}

/** Both days are included, in UTC like the statistics. `until` is the day after the last. */
export function parsePeriod(from: string | null, to: string | null): { start: Date; until: Date } | null {
  const start = parseDay(from);
  const last = parseDay(to);
  if (!start || !last || start > last) return null;
  return { start, until: new Date(last.getTime() + DAY) };
}
