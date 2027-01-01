import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

const notes = vi.hoisted((): string[] => []);
vi.mock("@/lib/security/events", () => ({ note: (kind: string) => void notes.push(kind) }));

import { readdirSync } from "node:fs";
import { SHORT_LINK_PATHS } from "@/lib/links/code";
import { visitorPage } from "@/lib/links/visitor-page";
import { readBody } from "@/lib/security/body";
import { flooding } from "@/lib/security/flood";
import { networkOf } from "@/lib/security/network";
import { pagePolicy, VISITOR_POLICY } from "@/lib/security/policy";

const from = (ip: string) => new Headers({ "x-real-ip": ip });

describe("one network", () => {
  it("keeps an IPv4 address whole", () => {
    expect(networkOf("203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("unknown")).toBe("unknown");
  });
  it("counts all IPv6 addresses of one home as one, however they are written", () => {
    const home = networkOf("2001:db8:12:34::1");
    expect(networkOf("2001:0db8:0012:0034:ffff:1:2:3")).toBe(home);
    expect(networkOf("2001:DB8:12:34:aaaa::")).toBe(home);
    expect(networkOf("2001:db8:12:35::1")).not.toBe(home);
    expect(networkOf("::1")).toBe("0:0:0:0::/64");
  });
});

describe("the flood brake", () => {
  it("lets a full lecture hall through at once, then stops a script and frees it slowly", () => {
    const now = Date.now();
    const hall = from("198.51.100.1");
    for (let i = 0; i < 600; i++) expect(flooding("links", hall, now)).toBe(false);
    expect(flooding("links", hall, now)).toBe(true);
    expect(notes).toContain("flood");
    // Ten a second come back.
    for (let i = 0; i < 10; i++) expect(flooding("links", hall, now + 1000)).toBe(false);
    expect(flooding("links", hall, now + 1000)).toBe(true);
  });
  it("does not touch other networks or other parts of the site", () => {
    const now = Date.now();
    for (let i = 0; i < 700; i++) flooding("links", from("198.51.100.2"), now);
    expect(flooding("links", from("198.51.100.3"), now)).toBe(false);
    expect(flooding("pages", from("198.51.100.2"), now)).toBe(false);
  });
  it("is not fooled by new IPv6 addresses from the same home", () => {
    const now = Date.now();
    let stopped = 0;
    for (let i = 0; i < 1000; i++) if (flooding("links", from(`2001:db8:1:1::${i.toString(16)}`), now)) stopped++;
    expect(stopped).toBe(400);
  });
  it("lets everyone in when the address is not known, as on a developer's computer", () => {
    for (let i = 0; i < 1000; i++) expect(flooding("links", new Headers())).toBe(false);
  });
});

describe("reading a body", () => {
  const post = (body: BodyInit, headers = {}) =>
    new Request("http://localhost", { method: "POST", body, headers, duplex: "half" } as RequestInit);
  it("reads up to the limit and no further, even when the length is not given", async () => {
    expect((await readBody(post("abc"), 3))?.toString()).toBe("abc");
    expect(await readBody(post("abcd"), 3)).toBeNull();
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull: (out) => {
        sent++;
        out.enqueue(new Uint8Array(1024));
      },
    });
    expect(await readBody(post(endless), 4096)).toBeNull();
    expect(sent).toBeLessThan(10);
  });
});

describe("what a page may load", () => {
  it("allows the one script of the visitor pages, and nothing else", () => {
    const html = visitorPage("Password needed", "Enter it.");
    const scripts = [...html.matchAll(/<script>([^<]*)<\/script>/g)].map((found) => found[1]);
    expect(scripts).toHaveLength(1);
    expect(VISITOR_POLICY).toContain(`'sha256-${createHash("sha256").update(scripts[0]).digest("base64")}'`);
    expect(VISITOR_POLICY).not.toContain("script-src 'unsafe-inline'");
  });
  it("is strict for short links and not for our own pages", () => {
    const inside = /^\/:code\((.*)\)$/.exec(SHORT_LINK_PATHS)?.[1];
    const strict = new RegExp(`^/${inside}$`);
    for (const code of ["aB3xY9z", "my-poster", "admin-party", "docs2"]) expect(strict.test(`/${code}`)).toBe(true);
    // A page that is missing in the list of reserved names would lose its scripts.
    const pages = readdirSync("app", { withFileTypes: true }).filter((entry) => entry.isDirectory() && /^[a-z]/.test(entry.name) && !["i", "p"].includes(entry.name));
    expect(pages.length).toBeGreaterThan(8);
    for (const { name } of pages) expect(strict.test(`/${name}`), name).toBe(false);
  });
  it("allows eval only while developing, and never sets form-action", () => {
    expect(pagePolicy(false)).not.toContain("unsafe-eval");
    expect(pagePolicy(true)).toContain("unsafe-eval");
    // It would stop the way from a password form to the website behind the link.
    expect(pagePolicy(false) + VISITOR_POLICY).not.toContain("form-action");
  });
});
