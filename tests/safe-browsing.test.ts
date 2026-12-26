import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const settings = vi.hoisted(() => ({ SAFE_BROWSING_API_KEY: "test-key" }));
const reports = vi.hoisted((): string[] => []);
vi.mock("@/lib/env", () => ({ env: () => settings }));
vi.mock("@/lib/errors", () => ({
  reportError: async (where: string, error: Error) => void reports.push(`${where}: ${error.name}`),
}));

import { expressions, findThreat } from "@/lib/security/safe-browsing";

const hash = (text: string) => createHash("sha256").update(text).digest();
const listed = (text: string, threatType: string, attributes?: string[]) => ({
  fullHash: hash(text).toString("base64"),
  fullHashDetails: [{ threatType, attributes }],
});
const google = vi.fn<typeof fetch>();
const answer = (fullHashes?: unknown[], cacheDuration = "300s") =>
  google.mockImplementationOnce(async () => Response.json({ fullHashes, cacheDuration }));

beforeEach(() => {
  settings.SAFE_BROWSING_API_KEY = "test-key";
  reports.length = 0;
  google.mockReset();
  vi.stubGlobal("fetch", google);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("addresses in Google's form", () => {
  // The examples of developers.google.com/safe-browsing/reference/URLs.and.Hashing
  it.each([
    [
      "http://a.b.com/1/2.html?param=1",
      ["a.b.com/1/2.html?param=1", "a.b.com/1/2.html", "a.b.com/", "a.b.com/1/", "b.com/1/2.html?param=1", "b.com/1/2.html", "b.com/", "b.com/1/"],
    ],
    [
      "http://a.b.c.d.e.f.com/1.html",
      ["a.b.c.d.e.f.com", "c.d.e.f.com", "d.e.f.com", "e.f.com", "f.com"].flatMap((host) => [`${host}/1.html`, `${host}/`]),
    ],
    ["http://1.2.3.4/1/", ["1.2.3.4/1/", "1.2.3.4/"]],
  ])("lists what to look up for %s", (address, expected) => {
    expect(expressions(address).toSorted()).toEqual(expected.toSorted());
  });

  it.each([
    ["http://host.example/%25%32%35", "host.example/%25"],
    ["http://host.example/%2525252525252525", "host.example/%25"],
    ["http://host.example/asdf%25%32%35asd", "host.example/asdf%25asd"],
    ["http://www.EXAMPLE.com:8080/blah/..", "www.example.com/"],
    ["http://www.example.com/a/./b/../c//d.html#part", "www.example.com/a/c/d.html"],
    ["http://www.example.com/q?r?s//t", "www.example.com/q?r?s//t"],
    ["http://3279880203/blah", "195.127.0.11/blah"],
    ["http://www.example.com/%E4%BD%A0", "www.example.com/%E4%BD%A0"],
    ["http://www.example.com/你", "www.example.com/%E4%BD%A0"],
    ["http://www.example.com/a%0Ab", "www.example.com/a%0Ab"],
    ["https://münchen.example/", "xn--mnchen-3ya.example/"],
    ["http://[2001:db8::1]/x", "[2001:db8::1]/x"],
  ])("writes %s as %s", (address, expected) => {
    expect(expressions(address)[0]).toBe(expected);
  });

  it("stays below Google's limit for the longest address", () => {
    expect(expressions(`https://${"a.".repeat(50)}example.com/${"b/".repeat(500)}?c=1`).length).toBeLessThanOrEqual(30);
  });
});

describe("asking Google", () => {
  it("sends 4 bytes of each hash and nothing else about the address", async () => {
    answer();
    expect(await findThreat("https://secret-host.example/private/token-123?key=abc")).toBeNull();
    const [url, init] = google.mock.calls[0];
    const query = new URL(String(url)).searchParams;
    expect([...new Set(query.keys())]).toEqual(["alt", "hashPrefixes"]);
    for (const prefix of query.getAll("hashPrefixes")) expect(Buffer.from(prefix, "base64")).toHaveLength(4);
    expect(String(url)).not.toMatch(/secret|token|test-key/);
    expect(init?.body).toBeUndefined();
    expect(Object.keys(init?.headers ?? {})).toEqual(["x-goog-api-key"]);
  });

  it.each(["SOCIAL_ENGINEERING", "MALWARE", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"])("finds %s", async (type) => {
    const host = `${type.toLowerCase().replaceAll("_", "-")}.example`;
    answer([listed(`${host}/bad/`, type)]);
    expect(await findThreat(`https://www.${host}/bad/page.html`)).toBe(type);
  });

  it("ignores another address with the same prefix, trial entries and unknown kinds", async () => {
    const other = hash("same-prefix.example/");
    other[31] ^= 1;
    answer([{ fullHash: other.toString("base64"), fullHashDetails: [{ threatType: "MALWARE" }] }]);
    expect(await findThreat("https://same-prefix.example/")).toBeNull();
    answer([listed("trial.example/", "MALWARE", ["CANARY"]), listed("trial.example/", "SOMETHING_NEW")]);
    expect(await findThreat("https://trial.example/")).toBeNull();
    answer([listed("frame.example/", "MALWARE", ["FRAME_ONLY"])]);
    expect(await findThreat("https://frame.example/")).toBeNull();
  });

  it("keeps an answer as long as Google says, but never over 30 minutes", async () => {
    vi.useFakeTimers({ now: 0 });
    answer([listed("kept.example/", "MALWARE")], "86400s");
    expect(await findThreat("https://kept.example/")).toBe("MALWARE");
    vi.setSystemTime(29 * 60_000);
    expect(await findThreat("https://kept.example/")).toBe("MALWARE");
    expect(google).toHaveBeenCalledTimes(1);
    vi.setSystemTime(31 * 60_000);
    answer([]);
    expect(await findThreat("https://kept.example/")).toBeNull();
    expect(google).toHaveBeenCalledTimes(2);
  });
});

describe("when Google cannot answer", () => {
  it.each<[string, () => Promise<Response>, string]>([
    ["down", async () => { throw new TypeError("fetch failed: https://down.example/"); }, "TypeError"],
    ["too slow", async () => { throw new DOMException("late", "TimeoutError"); }, "TimeoutError"],
    ["refusing the key", async () => new Response("{}", { status: 400 }), "SafeBrowsing400"],
    ["over its limit", async () => new Response("{}", { status: 429 }), "SafeBrowsing429"],
    ["sending something odd", async () => new Response("<html>"), "SyntaxError"],
  ])("allows the address and reports it: %s", async (name, reply, error) => {
    google.mockImplementationOnce(reply);
    expect(await findThreat(`https://${name.replaceAll(" ", "-")}.example/`)).toBeNull();
    expect(reports).toEqual([`Safe Browsing: ${error}`]);
  });

  it("gives up after two seconds", async () => {
    google.mockImplementationOnce((_, init) => new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason))));
    const start = Date.now();
    expect(await findThreat("https://slow.example/")).toBeNull();
    expect(Date.now() - start).toBeLessThan(2500);
  });

  it("asks nobody without a key", async () => {
    settings.SAFE_BROWSING_API_KEY = "";
    expect(await findThreat("https://no-key.example/")).toBeNull();
    expect(google).not.toHaveBeenCalled();
    expect(reports).toEqual([]);
  });
});
