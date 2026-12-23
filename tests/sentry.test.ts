import { describe, expect, it } from "vitest";
import { scrub, scrubText } from "@/lib/sentry/scrub";

describe("what Sentry gets", () => {
  it("has no email addresses", () => {
    expect(scrubText("No user jane.doe+x@site.example found")).toBe("No user [email] found");
    expect(scrubText("GET /v1/users?query=jane%40site.example")).toBe("GET /v1/users");
    expect(scrubText('Key (email)=(jane@site.example) exists')).not.toContain("jane");
  });
  it("has no account or session ids", () => {
    expect(scrubText("/v1/sessions/sess_3NqGYVc4t4ON27skEvHOcntjq9f/refresh")).toBe("/v1/sessions/sess_[id]/refresh");
    expect(scrubText("user_not_found")).toBe("user_not_found");
  });
  it("has no IP addresses", () => {
    expect(scrubText("limit for 203.0.113.7 reached")).toBe("limit for [ip] reached");
    expect(scrubText("from 2001:db8:85a3:0:0:8a2e:370:7334")).toBe("from [ip]");
    expect(scrubText("from 2001:db8:85a3::7334 now")).not.toContain("7334");
  });
  it("has no query strings or passwords in addresses", () => {
    expect(scrubText("fetch https://site.example/a?token=abc#x failed")).toBe("fetch https://site.example/a failed");
    expect(scrubText("postgresql://user:secret@db.example/main")).toBe("postgresql://db.example/main");
  });
  it("leaves ordinary error texts alone", () => {
    for (const text of ["Cannot read properties of undefined (reading 'id')", "at 10:32:05", "What now? Try v11.29.0", "SELECT * FROM a WHERE b = ?"]) {
      expect(scrubText(text)).toBe(text);
    }
  });
  it("covers nested values and keeps the rest", () => {
    expect(scrub({ a: ["x@site.example", 3], b: { c: null, d: true } })).toEqual({ a: ["[email]", 3], b: { c: null, d: true } });
  });
});
