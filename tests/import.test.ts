import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { csvCell } from "@/lib/export/csv";
import { ROWS_MAX } from "@/lib/imports/limits";
import { decode, parseFile, readCells, readTime } from "@/lib/imports/parse";

const bytes = (text: string) => new TextEncoder().encode(text);
const rows = (text: string | Uint8Array) => {
  const parsed = parseFile(typeof text === "string" ? bytes(text) : text);
  if ("problem" in parsed) throw new Error(parsed.problem);
  return parsed.rows;
};
const problem = (text: string | Uint8Array) => {
  const parsed = parseFile(typeof text === "string" ? bytes(text) : text);
  return "problem" in parsed ? parsed.problem : null;
};

describe("encodings", () => {
  const text = "destination,tags\nhttps://a.example/,café\n";
  it("reads UTF-8 with and without its mark", () => {
    expect(rows(text)[0].tags).toEqual(["café"]);
    expect(rows(`\ufeff${text}`)[0]).toMatchObject({ line: 2, tags: ["café"] });
  });
  it("reads UTF-16 both ways", () => {
    for (const little of [true, false]) {
      const wide = new DataView(new ArrayBuffer(2 + text.length * 2));
      [..."\ufeff" + text].forEach((sign, at) => wide.setUint16(at * 2, sign.charCodeAt(0), little));
      expect(rows(new Uint8Array(wide.buffer))[0].tags).toEqual(["café"]);
    }
  });
  it("reads the old Windows code page", () => expect(decode(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe("café"));
});

describe("cells", () => {
  it("follow the rules for quotes", () => {
    expect(readCells('a,"b, ""c""\nd",e\r\nf,,\r"g"', ",")).toEqual([["a", 'b, "c"\nd', "e"], ["f", "", ""], ["g"]]);
    expect(readCells('a,"b', ",")).toBeNull();
    expect(readCells('5" pipe,x', ",")).toEqual([['5" pipe', "x"]]);
  });
  it("may be apart by semicolons or tabs, or as the file says", () => {
    for (const [sep, start] of [[";", ""], ["\t", ""], [";", "sep=;\r\n"], ["|", "sep=|\n"]]) {
      expect(rows(`${start}url${sep}name\nhttps://a.example/?a=1,2${sep}x\n`)[0]).toMatchObject({ destination: "https://a.example/?a=1,2", name: "x" });
    }
    expect(rows("sep=;\nurl;name\nhttps://a.example/;x")[0].line).toBe(3);
  });
});

describe("rows", () => {
  it("keep the number a spreadsheet shows, also after empty ones", () => {
    expect(rows('\n\nDestination,Name\n\nhttps://a.example/,"x\ny"\n,,\nhttps://b.example/,\n').map(({ line }) => line)).toEqual([5, 7]);
  });
  it("find their columns under other names and in any order", () => {
    const parsed = parseFile(bytes("Notes,Click limit,Long URL,Alias\nhi,\"1,000\",https://a.example/,x"));
    expect(parsed).toMatchObject({ ignored: ["Notes"], rows: [{ destination: "https://a.example/", name: "x", limit: "1000" }] });
  });
  it("survive a way through TapTrail's own downloads", () => {
    expect(rows(`destination,tags\nhttps://a.example/,${csvCell("=SUM(A1)")}`)[0].tags).toEqual(["=SUM(A1)"]);
  });
  it("split tags by comma, semicolon or line", () => expect(rows('url,tags\nhttps://a.example/,"a, b;c|d,,"')[0].tags).toEqual(["a", "b", "c", "d"]));
  it("explain files that do not work", () => {
    expect(problem("")).toMatch(/empty/);
    expect(problem("\n\n")).toMatch(/empty/);
    expect(problem("https://a.example/\nhttps://b.example/")).toMatch(/first row/);
    expect(problem("destination\n\n")).toMatch(/no rows/);
    expect(problem('destination\n"https://a.example/')).toMatch(/quote/);
    expect(problem(new Uint8Array([0x50, 0x4b, 3, 4]))).toMatch(/Excel/);
    expect(problem(new Uint8Array([0x89, 0x50, 0, 1]))).toMatch(/not a CSV/);
    expect(problem(`url\n${"https://a.example/\n".repeat(ROWS_MAX + 1)}`)).toMatch(/501 rows/);
    expect(problem(`url\n${"https://a.example/\n".repeat(ROWS_MAX)}`)).toBeNull();
  });
  it("read the template without a problem", () => expect(rows(new Uint8Array(readFileSync("public/taptrail-links.csv")))).toHaveLength(2));
});

describe("times", () => {
  it("count in the zone of the computer when they name none", () => {
    expect(readTime("2027-05-01 18:00")).toBe(new Date(2027, 4, 1, 18, 0).toISOString());
    expect(readTime("2027-5-1")).toBe(new Date(2027, 4, 1, 23, 59).toISOString());
  });
  it("count in the zone they name", () => {
    expect(readTime("2027-05-01T18:00:00Z")).toBe("2027-05-01T18:00:00.000Z");
    expect(readTime("2027-05-01 18:00+05:30")).toBe("2027-05-01T12:30:00.000Z");
    expect(readTime("2027-05-01T00:30-0200")).toBe("2027-05-01T02:30:00.000Z");
  });
  it.each(["01/05/2027", "01-05-2027 18:00", "2027-02-31", "2027-02-31T10:00Z", "2027-05-01 25:00", "2027-13-01", "soon", ""])("refuse %s", (typed) => expect(readTime(typed)).toBeNull());
});
