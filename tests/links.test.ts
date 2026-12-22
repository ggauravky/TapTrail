import { describe, expect, it } from "vitest";
import { checkAlias, isCodeShape, isReserved, randomCode } from "@/lib/links/code";
import { checkDestination } from "@/lib/links/destination";

const APP = "https://taptrail.example";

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
  ])("accepts %s", (input, value) => {
    expect(checkDestination(input, APP)).toEqual({ ok: true, value });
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
    `https://example.com/${"a".repeat(2050)}`,
  ])("rejects %j", (input) => expect(checkDestination(input, APP).ok).toBe(false));
});
