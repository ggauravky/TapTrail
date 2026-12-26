import { describe, expect, it } from "vitest";
import { checkAlias, isCodeShape, isReserved, randomCode } from "@/lib/links/code";
import { checkDestination } from "@/lib/links/destination";
import { findLookalike } from "@/lib/links/lookalike";
import { movedPage, ownHosts } from "@/lib/links/own-hosts";

const OWN = ["taptrail.example", "taptrail.vercel.app"];

const OLD = "usetaptrail.vercel.app";
describe("random codes", () => {
  it("are 7 base62 characters and do not repeat", () => {
    const codes = Array.from({ length: 5000 }, randomCode);
    expect(codes.every((code) => /^[0-9A-Za-z]{7}$/.test(code))).toBe(true);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every(isCodeShape)).toBe(true);
  });
});

describe("aliases", () => {
  it("are trimmed and lowercased", () => {
    expect(checkAlias("  Spring-Menu ")).toEqual({ ok: true, value: "spring-menu" });
  });
  it.each(["ab", "a".repeat(51), "a b c", "-abc", "abc-", "a--b", "a_b", "a/b", "café", "a.b"])(
    "rejects %s",
    (alias) => expect(checkAlias(alias).ok).toBe(false),
  );
  it.each(["dashboard", "API", "sign-in", "admin", "robots"])("reserves %s", (alias) => {
    expect(isReserved(alias)).toBe(true);
    expect(checkAlias(alias).ok).toBe(false);
  });
});

describe("destinations", () => {
  it.each([
    ["https://example.com/a?b=1#c", "https://example.com/a?b=1#c"],
    ["http://example.com", "http://example.com/"],
    ["example.com/path", "https://example.com/path"],
    ["example.com:8080/x", "https://example.com:8080/x"],
    ["HTTPS://EXAMPLE.com", "https://example.com/"],
    ["http://8.8.8.8", "http://8.8.8.8/"],
    ["http://172.32.0.1", "http://172.32.0.1/"],
    ["http://[2606:4700::1111]", "http://[2606:4700::1111]/"],
    ["https://localhost.example.com", "https://localhost.example.com/"],
    ["https://mytaptrail.example", "https://mytaptrail.example/"],
  ])("accepts %s", (input, value) => {
    expect(checkDestination(input, OWN)).toEqual({ ok: true, value });
  });
  it.each([
    "",
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "javascript:1",
    "java\nscript:alert(1)",
    "data:text/html,x",
    "file:///etc/passwd",
    "ftp://example.com",
    "https://user:pass@example.com",
    "https://localhost",
    "not a url",
    "https://",
    "https://taptrail.example/abc",
    "https://TAPTRAIL.example./abc",
    "https://www.taptrail.example/abc",
    "https://taptrail.vercel.app/abc",
    // This computer and private networks, however they are written.
    "http://localhost:3000",
    "http://app.localhost",
    "http://localhost./x",
    "http://127.0.0.1",
    "http://127.1",
    "http://0x7f000001",
    "http://2130706433",
    "http://0177.0.0.1",
    "http://0.0.0.0",
    "10.1.2.3/admin",
    "http://172.16.0.1",
    "http://172.31.255.255",
    "http://192.168.1.1",
    "http://169.254.169.254/latest/meta-data",
    "http://100.64.0.1",
    "http://[::1]",
    "http://[::]",
    "http://[fd12:3456::1]",
    "http://[fe80::1]",
    "http://[::ffff:192.168.1.1]",
    "http://[2002:c0a8:0101::1]",
    "http://printer.local",
    "http://wiki.corp.internal",
    "http://router.home.arpa",
    `https://example.com/${"a".repeat(2050)}`,
  ])("rejects %j", (input) => expect(checkDestination(input, OWN).ok).toBe(false));
});

describe("TapTrail's own addresses", () => {
  it("include production and preview addresses", () => {
    expect(
      ownHosts("https://preview.example", { VERCEL_PROJECT_PRODUCTION_URL: "live.example", VERCEL_URL: "one-off.example" }),
    ).toEqual(["preview.example", "live.example", "one-off.example", OLD]);
    expect(ownHosts("http://localhost:3000", {})).toEqual(["localhost", OLD]);
  });

  it("still knows the old address after a move to a new domain", () => {
    const hosts = ownHosts("https://tap.example", { VERCEL_PROJECT_PRODUCTION_URL: "tap.example" });
    expect(checkDestination(`https://${OLD}/spring-menu`, hosts).ok).toBe(false);
  });

  it.each([
    [`https://${OLD}/dashboard/links/1?days=30`, "https://tap.example", "https://tap.example/dashboard/links/1?days=30"],
    [`https://${OLD}/`, "https://tap.example", "https://tap.example/"],
    [`https://${OLD}//evil.example/x`, "https://tap.example", "https://tap.example//evil.example/x"],
    // Not moved: there is no new domain yet, other hosts, and addresses for programs.
    [`https://${OLD}/dashboard`, `https://${OLD}`, null],
    ["https://tap.example/dashboard", "https://tap.example", null],
    ["https://preview.example/dashboard", "https://tap.example", null],
    ["http://localhost:3000/", "http://localhost:3000", null],
    [`https://${OLD}/api/webhooks/clerk`, "https://tap.example", null],
  ])("moves the page %s of an app at %s to %s", (from, app, to) => {
    expect(movedPage(new URL(from).host, new URL(from), app)?.href ?? null).toBe(to);
  });
});

describe("look-alike sites", () => {
  const read = (address: string) => findLookalike(new URL(`https://${address}`).hostname);
  it.each([
    ["paypa1.com", "PayPal"],
    ["paypaI-login.com".replace("I", "1"), "PayPal"],
    ["g00gle.com", "Google"],
    ["rnicrosoft.com", "Microsoft"],
    ["\u0440aypal.com", "PayPal"],
    ["\u0430pple.com", "Apple"],
    ["g\u00f6ogle.com", "Google"],
    ["paypal.com.account-check.example", "PayPal"],
    ["login.paypal.com.evil.co.uk", "PayPal"],
    ["1nstagram.com", "Instagram"],
  ])("blocks %s", (address, name) => expect(read(address)).toEqual({ name, certain: true }));
  it.each([
    ["paypal-login.com", "PayPal"],
    ["secure-paypal.vercel.app", "PayPal"],
    ["paypallogin.example", "PayPal"],
    ["gooogle.com", "Google"],
    ["googel.com", "Google"],
    ["paypal.xyz", "PayPal"],
    ["paypal-verify.github.io", "PayPal"],
  ])("asks about %s", (address, name) => expect(read(address)).toEqual({ name, certain: false }));
  it.each([
    "google.com",
    "mail.google.com",
    "amazon.in",
    "www.amazon.co.uk",
    "paypal.com.br",
    "login.microsoft.com",
    "github.io",
    "ggauravky.github.io",
    "github.blog",
    "apple-pie-recipes.com",
    "pineapple.com",
    "paypay.ne.jp",
    "netflix.fandom.com",
    "google.slack.com",
    "example.com",
    "m\u00fcnchen.de",
    "8.8.8.8",
    "[2606:4700::1111]",
  ])("leaves %s alone", (address) => expect(read(address)).toBeNull());
});
