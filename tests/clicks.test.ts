import { describe, expect, it } from "vitest";
import { clientOf, countryOf, referrerHostOf, trafficType } from "@/lib/clicks/classify";
import { clientIp, visitorHash } from "@/lib/security/visitor";
import { fillDays, parseRange, rangeStart } from "@/lib/stats/series";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1";
const h = (init: Record<string, string>) => new Headers(init);

describe("traffic type", () => {
  it("counts ordinary browsers", () => {
    expect(trafficType("GET", h({ "user-agent": CHROME }))).toBe("HUMAN");
    expect(trafficType("GET", h({ "user-agent": IPHONE }))).toBe("HUMAN");
  });
  it.each([
    ["HEAD", { "user-agent": CHROME }, "HEAD"],
    ["GET", { "user-agent": CHROME, "sec-purpose": "prefetch;prerender" }, "PREFETCH"],
    ["GET", { "user-agent": CHROME, purpose: "prefetch" }, "PREFETCH"],
    ["GET", { "user-agent": "WhatsApp/2.24.1 A" }, "PREVIEW"],
    ["GET", { "user-agent": "Slackbot-LinkExpanding 1.0" }, "PREVIEW"],
    ["GET", { "user-agent": "facebookexternalhit/1.1" }, "PREVIEW"],
    ["GET", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }, "BOT"],
    ["GET", { "user-agent": "curl/8.10.1" }, "BOT"],
    ["GET", {}, "BOT"],
  ])("%s %j is %s", (method, headers, type) => {
    expect(trafficType(method, h(headers as Record<string, string>))).toBe(type);
  });
});

describe("click details", () => {
  it("reads the device", () => {
    expect(clientOf(h({ "user-agent": CHROME }))).toMatchObject({ device: "DESKTOP", browser: "Chrome" });
    expect(clientOf(h({ "user-agent": IPHONE }))).toMatchObject({ device: "MOBILE", os: "iOS" });
    expect(clientOf(h({}))).toEqual({ device: "OTHER", browser: "Other", os: "Other" });
  });

  it.each([
    ["Windows NT 10.0; Win64; x64", "Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0", "Edge", "Windows"],
    ["Linux; Android 10; K", "SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36", "Samsung Internet", "Android"],
    ["iPhone; CPU iPhone OS 18_6 like Mac OS X", "CriOS/140.0.0.0 Mobile/15E148 Safari/604.1", "Chrome", "iOS"],
    ["iPhone; CPU iPhone OS 18_6 like Mac OS X", "Mobile/22G86 Instagram 395.0.0.31.85", "Safari", "iOS"],
    ["Macintosh; Intel Mac OS X 10_15_7", "Version/26.0 Safari/605.1.15", "Safari", "macOS"],
    ["X11; CrOS x86_64 14541.0.0", "Chrome/140.0.0.0 Safari/537.36", "Chrome", "Chrome OS"],
  ])("reads %s %s as %s on %s", (system, rest, browser, os) => {
    const agent = `Mozilla/5.0 (${system}) AppleWebKit/537.36 (KHTML, like Gecko) ${rest}`;
    expect(clientOf(h({ "user-agent": agent }))).toMatchObject({ browser, os });
  });

  it("keeps no text that a visitor made up", () => {
    const made = clientOf(h({ "user-agent": "someone@example.com/1.0 (secret) x" }));
    expect(made).toEqual({ device: "OTHER", browser: "Other", os: "Other" });
  });
  it("accepts only two-letter countries", () => {
    expect(countryOf(h({ "x-vercel-ip-country": "in" }))).toBe("IN");
    expect(countryOf(h({ "x-vercel-ip-country": "<b>" }))).toBeNull();
    expect(countryOf(h({}))).toBeNull();
  });
  it("keeps only the referring site", () => {
    const app = "https://taptrail.example";
    const from = (referer: string) => referrerHostOf(h({ referer }), app);
    expect(from("https://www.News.example/story?email=a@b.c")).toBe("news.example");
    expect(from("https://taptrail.example/dashboard")).toBeNull();
    expect(from("android-app://com.example")).toBeNull();
    expect(from("nonsense")).toBeNull();
  });
});

describe("visitor hash", () => {
  const base = { scope: "link-1", day: "2026-12-23", ip: "203.0.113.7", agent: CHROME };
  const hash = visitorHash("s".repeat(32), base);
  it("is stable within a day and never contains the IP", () => {
    expect(visitorHash("s".repeat(32), { ...base })).toBe(hash);
    expect(hash).toHaveLength(43);
    expect(hash).not.toContain(base.ip);
  });
  it("changes with the day, link, IP and key", () => {
    const others = [
      visitorHash("s".repeat(32), { ...base, day: "2026-12-24" }),
      visitorHash("s".repeat(32), { ...base, scope: "link-2" }),
      visitorHash("s".repeat(32), { ...base, ip: "203.0.113.8" }),
      visitorHash("t".repeat(32), base),
    ];
    expect(new Set([hash, ...others]).size).toBe(5);
  });
  it("prefers the address Vercel sets", () => {
    const headers = h({ "x-vercel-forwarded-for": "203.0.113.7", "x-forwarded-for": "1.1.1.1" });
    expect(clientIp(headers)).toBe("203.0.113.7");
  });
});

describe("series", () => {
  it("fills missing days across a month end and ends today", () => {
    const start = rangeStart(new Date("2026-03-02T23:59:00Z"), 7);
    const days = fillDays([{ day: "2026-02-28", clicks: 4, visitors: 2 }], start, 7);
    expect(days.map((day) => day.day)).toEqual([
      "2026-02-24", "2026-02-25", "2026-02-26", "2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02",
    ]);
    expect(days.reduce((sum, day) => sum + day.clicks, 0)).toBe(4);
  });
  it("falls back to 30 days", () => {
    expect(parseRange("90")).toBe(90);
    expect(parseRange("999")).toBe(30);
    expect(parseRange(["7"])).toBe(30);
  });
});
