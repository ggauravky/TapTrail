import { ROWS_MAX } from "@/lib/imports/limits";

/** One row as it goes to the server. Every value is still text that nobody checked. */
export type FileRow = {
  /** Its row in the file, counted like spreadsheets do. */
  line: number;
  destination: string;
  name: string;
  tags: string[];
  /** An exact time in UTC, or what was typed when that is no time. */
  expires: string;
  limit: string;
};
export type ParsedFile = { rows: FileRow[]; /** Columns that TapTrail does not use. */ ignored: string[] } | { problem: string };

/** What people call the columns, without capitals and signs. The first is the one in the template. */
const columns = {
  destination: ["destination", "url", "longurl", "address", "link", "target", "destinationurl", "originalurl"],
  name: ["name", "alias", "slug", "shortname", "code", "customname", "backhalf"],
  tags: ["tags", "tag", "labels"],
  expires: ["expiresat", "expires", "expiry", "enddate", "expirydate", "expirationdate"],
  limit: ["clicklimit", "maxclicks", "limit"],
} as const;
type Column = keyof typeof columns;

/** Excel saves "Unicode text" as UTF-16, and plain CSV in the old code page of the computer. */
export function decode(bytes: Uint8Array): string {
  const [first, second] = bytes;
  const wide = first === 0xff && second === 0xfe ? "utf-16le" : first === 0xfe && second === 0xff ? "utf-16be" : null;
  if (wide) return new TextDecoder(wide).decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Whichever sign the first row has most often outside quotes. Excel in many countries writes semicolons. */
function findSeparator(text: string): string {
  const counts = new Map([[",", 0], [";", 0], ["\t", 0]]);
  let quoted = false;
  for (const sign of text) {
    if (sign === '"') quoted = !quoted;
    else if (!quoted && (sign === "\n" || sign === "\r")) break;
    else if (!quoted && counts.has(sign)) counts.set(sign, counts.get(sign)! + 1);
  }
  return [...counts].reduce((best, next) => (next[1] > best[1] ? next : best))[0];
}

/** Rows of cells, as RFC 4180 describes them. Null when a quote never ends. */
export function readCells(text: string, separator: string): string[][] | null {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  for (let at = 0; at < text.length; at++) {
    const sign = text[at];
    if (quoted) {
      if (sign !== '"') cell += sign;
      else if (text[at + 1] === '"') {
        cell += '"';
        at++;
      } else quoted = false;
    } else if (sign === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (sign === separator) endCell();
    else if (sign === "\n" || sign === "\r") {
      if (sign === "\r" && text[at + 1] === "\n") at++;
      endCell();
      rows.push(row);
      row = [];
    } else cell += sign;
  }
  if (quoted) return null;
  if (cell !== "" || row.length > 0) {
    endCell();
    rows.push(row);
  }
  return rows;
}

const DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i;

/**
 * A time without a zone counts in the time zone of this computer, and a day without a time
 * until its end. Days like 01/05/2027 are refused: half the world reads another month.
 */
export function readTime(typed: string): string | null {
  const [, year, month, day, hour, minute, second = "0", zone] = DATE.exec(typed.trim()) ?? [];
  if (!year) return null;
  const parts = [Number(year), Number(month) - 1, Number(day), Number(hour ?? 23), Number(minute ?? 59), Number(second)] as const;
  const time = zone ? new Date(Date.UTC(...parts)) : new Date(...parts);
  const real = zone
    ? time.getUTCMonth() === parts[1] && time.getUTCDate() === parts[2]
    : time.getMonth() === parts[1] && time.getDate() === parts[2];
  // JavaScript turns 31 February into 3 March, and 25:00 into the next day.
  if (!real || parts[3] > 23 || parts[4] > 59 || parts[5] > 59) return null;
  if (zone && !/^z$/i.test(zone)) {
    const [, sign, hours, minutes] = /^([+-])(\d{2}):?(\d{2})$/.exec(zone)!;
    time.setTime(time.getTime() - (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes)) * 60_000);
  }
  return time.toISOString();
}

/** TapTrail's own downloads put ' before cells that a spreadsheet would run. */
const clean = (cell = "") => cell.trim().replace(/^'(?=[=+\-@])/, "");

export function parseFile(bytes: Uint8Array): ParsedFile {
  // A spreadsheet or a picture is no text, whatever its name says.
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return { problem: "This is an Excel file. In Excel, choose Save as, then CSV." };
  const text = decode(bytes).replace(/^\ufeff/, "");
  if (text.includes("\0")) return { problem: "This is not a CSV file." };
  // Excel puts this line first when it wants to name the separator.
  const named = /^sep=(.)\r?\n/i.exec(text);
  const cells = readCells(named ? text.slice(named[0].length) : text, named ? named[1] : findSeparator(text));
  if (!cells) return { problem: 'A quote (") in this file never ends. Check the cells that have quotes.' };
  const start = named ? 2 : 1;
  const top = cells.findIndex((row) => row.some((cell) => cell.trim() !== ""));
  if (top === -1) return { problem: "This file is empty." };

  const titles = cells[top].map((title) => title.trim());
  const found: Partial<Record<Column, number>> = {};
  const ignored: string[] = [];
  titles.forEach((title, at) => {
    const plain = title.toLowerCase().replace(/[^a-z]/g, "");
    const column = (Object.keys(columns) as Column[]).find((name) => (columns[name] as readonly string[]).includes(plain));
    if (column && found[column] === undefined) found[column] = at;
    else if (title) ignored.push(title);
  });
  if (found.destination === undefined) return { problem: 'The first row must name the columns, and one must be "destination". The template shows how.' };

  const rows = cells.flatMap((row, at): FileRow[] => {
    if (at <= top || row.every((cell) => cell.trim() === "")) return [];
    const value = (column: Column) => (found[column] === undefined ? "" : clean(row[found[column]]));
    const expires = value("expires");
    return [
      {
        line: at + start,
        destination: value("destination"),
        name: value("name"),
        tags: value("tags").split(/[,;|]/).map((tag) => tag.trim()).filter(Boolean),
        expires: readTime(expires) ?? expires,
        limit: value("limit").replace(/(?<=\d)[ ,.](?=\d{3}\b)/g, ""),
      },
    ];
  });
  if (rows.length === 0) return { problem: "This file has no rows below the names of the columns." };
  if (rows.length > ROWS_MAX) return { problem: `This file has ${rows.length.toLocaleString("en")} rows. Up to ${ROWS_MAX} work at once, so split it.` };
  return { rows, ignored };
}
