import { describe, expect, it } from "vitest";
import { hashKey, newKey, readKey } from "@/lib/keys/key";
import { scrub } from "@/lib/sentry/scrub";
import { config } from "@/proxy";

describe("API keys", () => {
  it("are long, random and easy to recognise", () => {
    const keys = new Set(Array.from({ length: 200 }, newKey));
    expect(keys.size).toBe(200);
    for (const key of keys) expect(key).toMatch(/^tt_[0-9A-Za-z]{43}$/);
  });

  it("are stored as a hash that does not contain them", () => {
    const key = newKey();
    expect(hashKey(key)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashKey(key)).toBe(hashKey(key));
    expect(hashKey(key)).not.toBe(hashKey(newKey()));
  });

  it("are read from the header, also when someone left out the word Bearer", () => {
    const key = newKey();
    for (const header of [`Bearer ${key}`, `bearer   ${key} `, key]) expect(readKey(header)).toBe(key);
  });

  it("are refused before the database when they cannot be ours", () => {
    const key = newKey();
    for (const header of [null, "", "Bearer", `Basic ${key}`, `Bearer ${key}x`, `Bearer ${key.slice(0, -1)}`, `Bearer ${key} ${key}`, "Bearer eyJhbGciOiJSUzI1NiJ9.e30.x", `Bearer ' OR 1=1 --`]) {
      expect(readKey(header)).toBeNull();
    }
  });

  it("never reach Sentry", () => {
    const key = newKey();
    const sent = JSON.stringify(scrub({ message: `Bearer ${key} failed`, extra: { list: [key, `x=${key}&y`] } }));
    expect(sent).not.toContain(key.slice(3, 15));
  });
});

describe("the proxy", () => {
  // Next.js turns these paths into expressions in the same way.
  const api = config.matcher.find((path) => typeof path === "string" && path.startsWith("/api/")) as string;
  const matches = (path: string) => new RegExp(`^${api}$`).test(path);

  it("keeps Clerk away from the MCP address only", () => {
    expect(matches("/api/mcp")).toBe(false);
    for (const path of ["/api/mcp2", "/api/mcp/x", "/api/links/1/qr", "/api/export"]) expect(matches(path)).toBe(true);
  });
});
