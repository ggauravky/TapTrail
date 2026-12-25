import { describe, expect, it } from "vitest";
import { csvCell, csvRow, parsePeriod } from "@/lib/export/csv";
import { readOptions, TAGS_MAX } from "@/lib/links/options";
import { sourceName, taggedUrl, toSource } from "@/lib/links/source";
import { linkState } from "@/lib/links/state";
import { readUtm, setUtm } from "@/lib/links/utm";
import { visitorPage } from "@/lib/links/visitor-page";
import { hashPassword, passwordMatches } from "@/lib/security/password";

const now = new Date("2026-12-23T10:00:00Z");
const form = (values: [string, string][]) => {
  const data = new FormData();
  for (const [name, value] of values) data.append(name, value);
  return data;
};
const read = (values: [string, string][], current?: Parameters<typeof readOptions>[2]) =>
  readOptions(form(values), now, current);

describe("link state", () => {
  const link = { blockedAt: null, owner: { blockedAt: null, deletedAt: null }, disabledAt: null, expiresAt: null, clickLimit: null, totalClicks: 5 };
  it("stops at the exact expiry time and at the exact limit", () => {
    expect(linkState(link, now)).toBe("on");
    expect(linkState({ ...link, expiresAt: new Date(now.getTime() + 1) }, now)).toBe("on");
    expect(linkState({ ...link, expiresAt: now }, now)).toBe("expired");
    expect(linkState({ ...link, clickLimit: 6 }, now)).toBe("on");
    expect(linkState({ ...link, clickLimit: 5 }, now)).toBe("full");
    expect(linkState({ ...link, disabledAt: now, expiresAt: now }, now)).toBe("off");
  });
});

describe("options", () => {
  it("treats empty fields as no rule, and an empty password as no change", () => {
    const { options, errors } = read([["expiresAt", ""], ["clickLimit", " "], ["password", ""], ["tag", " "]]);
    expect(options).toEqual({ tags: [], expiresAt: null, clickLimit: null, password: undefined });
    expect(Object.values(errors).filter(Boolean)).toEqual([]);
  });

  it("refuses past, half-typed and absurd dates", () => {
    expect(read([["expiresAt", "2026-12-23T09:59:00Z"]]).errors.expiresAt).toMatch(/future/);
    expect(read([["expiresAt", "incomplete"]]).errors.expiresAt).toMatch(/full date/);
    expect(read([["expiresAt", "+012026-12-23T09:59:00Z"]]).errors.expiresAt).toMatch(/full date/);
    expect(read([["expiresAt", "2026-12-23T10:01:00Z"]]).errors.expiresAt).toBeUndefined();
  });

  it("keeps values that are already saved, even once they are reached", () => {
    const current = { expiresAt: new Date("2026-12-01T00:00:00Z"), clickLimit: 5, totalClicks: 5 };
    const same = read([["expiresAt", "2026-12-01T00:00:00.000Z"], ["clickLimit", "5"]], current);
    expect(same.errors.expiresAt).toBeUndefined();
    expect(same.errors.clickLimit).toBeUndefined();
    expect(read([["clickLimit", "4"]], current).errors.clickLimit).toMatch(/already has 5/);
  });

  it("accepts only whole click limits in range", () => {
    for (const bad of ["0", "-1", "1.5", "1e3", "abc", "1000001"]) {
      expect(read([["clickLimit", bad]]).errors.clickLimit, bad).toBeDefined();
    }
    expect(read([["clickLimit", "1000000"]]).options.clickLimit).toBe(1_000_000);
  });

  it("cleans, merges and limits tags", () => {
    expect(read([["tag", " Menu "], ["tag", "menu"], ["tag", "हिंदी  मेनू"]]).options.tags).toEqual(["menu", "हिंदी मेनू"]);
    expect(read([["tag", "<b>"]]).errors.tags).toBeDefined();
    const many = Array.from({ length: TAGS_MAX + 1 }, (_, i): [string, string] => ["tag", `t${i}`]);
    expect(read(many).errors.tags).toMatch(/up to/);
  });

  it("tells keeping, changing and removing a password apart", () => {
    expect(read([["password", "long enough"]]).options.password).toBe("long enough");
    expect(read([["removePassword", "on"]]).options.password).toBeNull();
    expect(read([["password", "short"]]).errors.password).toBeDefined();
  });
});

describe("password", () => {
  it("salts every hash and never contains the password", async () => {
    const [one, two] = await Promise.all([hashPassword("open sesame"), hashPassword("open sesame")]);
    expect(one).not.toBe(two);
    expect(one).not.toContain("sesame");
    expect(one.length).toBeLessThanOrEqual(200);
    expect(await passwordMatches("open sesame", one)).toBe(true);
    expect(await passwordMatches("Open sesame", one)).toBe(false);
    expect(await passwordMatches("open sesame", "broken")).toBe(false);
  });
});

describe("UTM", () => {
  it("leaves existing parameters and the fragment exactly as they were", () => {
    const before = "https://a.example/p?q=a%20b&flag&x=1+2#part?no";
    const after = setUtm(before, "source", "news letter&co");
    expect(after).toBe("https://a.example/p?q=a%20b&flag&x=1+2&utm_source=news%20letter%26co#part?no");
    expect(readUtm(after).source).toBe("news letter&co");
    expect(setUtm(after, "source", "")).toBe(before);
  });

  it("changes a value in place and drops repeats", () => {
    expect(setUtm("https://a.example/?utm_medium=x&b=1&utm_medium=y", "medium", "z")).toBe(
      "https://a.example/?utm_medium=z&b=1",
    );
    expect(setUtm("https://a.example", "campaign", "c")).toBe("https://a.example?utm_campaign=c");
    expect(readUtm("https://a.example/?utm_source=%zz").source).toBe("%zz");
  });
});

describe("source tags", () => {
  it("reads only safe tags", () => {
    expect(toSource("WhatsApp")).toBe("whatsapp");
    expect(toSource(" Shop window! ")).toBe("shop-window");
    expect(toSource("<script>")).toBe("script");
    expect(toSource("!!!")).toBeNull();
    expect(toSource(null)).toBeNull();
    expect(toSource(`${"a".repeat(29)}-b`)).toBe("a".repeat(29));
  });
  it("names them for people", () => {
    expect(sourceName(null)).toBe("Plain link");
    expect(sourceName("qr")).toBe("QR code");
    expect(sourceName("constructor")).toBe("constructor");
    expect(taggedUrl("https://t.example/menu", "qr")).toBe("https://t.example/menu?via=qr");
  });
});

describe("CSV", () => {
  it("disarms formulas and escapes quotes", () => {
    for (const bad of ["=1+1", "+1", "-1", "@SUM(A1)", " =1", "\t=1", "\r1", "＝1"]) {
      expect(csvCell(bad), JSON.stringify(bad)).toBe(`"'${bad}"`);
    }
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell("https://a.example/?x=1")).toBe('"https://a.example/?x=1"');
    expect(csvRow(["a", null])).toBe('"a",""\r\n');
  });
  it("includes both days and refuses impossible periods", () => {
    expect(parsePeriod("2026-12-01", "2026-12-01")).toEqual({
      start: new Date("2026-12-01T00:00:00Z"),
      until: new Date("2026-12-02T00:00:00Z"),
    });
    expect(parsePeriod("2026-12-02", "2026-12-01")).toBeNull();
    expect(parsePeriod("2026-02-31", "2026-12-01")).toBeNull();
    expect(parsePeriod(null, "2026-12-01")).toBeNull();
  });
});

describe("visitor page", () => {
  it("escapes what it is given", () => {
    const html = visitorPage("T", "t", { password: true, button: "Go", error: "<i>", visitId: "x", from: '"><script>x' });
    expect(html).not.toContain("<script>x");
    expect(html).not.toContain("<i>");
  });
});
