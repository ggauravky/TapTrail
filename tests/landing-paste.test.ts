import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => new Map() }));

import { packPending, unpackPending, type Pending } from "@/lib/landing/pending";
import { suggestName } from "@/lib/landing/suggest-name";
import { checkAlias } from "@/lib/links/code";
import { PENDING_PAGE, safeNext, signInPath } from "@/lib/sign-in/paths";

describe("the name suggested for a pasted address", () => {
  it.each([
    ["https://github.com/ann/recipe-app", "recipe-app"],
    ["https://github.com/ann/recipe-app/", "recipe-app"],
    ["https://site.example/files/Spring%20Menu.pdf", "spring-menu"],
    ["https://site.example/r%C3%A9sum%C3%A9", "resume"],
    ["https://site.example/events/2027-open-day", "2027-open-day"],
    ["https://site.example/workshop/index.html", "workshop"],
    ["https://site.example/blog/how-to-glaze-a-bowl-without-any-cracks", "how-to-glaze-a-bowl-without"],
  ])("%s → %s", (address, name) => {
    expect(suggestName(address)).toBe(name);
    expect(checkAlias(name).ok).toBe(true);
  });

  it.each([
    "https://site.example",
    "https://site.example/?token=private-words",
    "https://site.example/#private-words",
    "https://docs.google.com/forms/d/e/1FAIpQLSd3xYz0/viewform",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://site.example/share/XkPqRtYuWzAbCd",
    "https://site.example/3f2504e0-4f89-41d3-9a0c-0305e82c3301",
    "https://site.example/20270102",
    "https://site.example/dashboard",
    "https://site.example/%E0%A4%A",
    "https://site.example/日本語",
    `https://site.example/${"averylongword".repeat(5)}`,
    "no address",
  ])("suggests nothing for %s", (address) => {
    expect(suggestName(address)).toBe("");
  });

  it("is never longer than a name may be", () => {
    expect(checkAlias(suggestName(`https://site.example/${"long-words-".repeat(20)}`)).ok).toBe(true);
    expect(suggestName(`https://site.example/${"long-words-".repeat(20)}`).length).toBeLessThanOrEqual(30);
  });
});

describe("the cookie for a link that waits", () => {
  const link: Pending = { key: "3f2504e0-4f89-41d3-9a0c-0305e82c3301", address: "https://site.example/a?b=c", alias: "open-day", own: true };
  const now = Date.now();
  const raw = (text: string) => Buffer.from(text).toString("base64url");

  it("gives back what was kept, for 30 minutes", () => {
    const kept = packPending(link, now);
    expect(unpackPending(kept, now)).toEqual(link);
    expect(unpackPending(kept, now + 29 * 60_000)).toEqual(link);
    expect(unpackPending(kept, now + 30 * 60_000)).toBeNull();
    expect(unpackPending(packPending({ ...link, alias: "", own: false }, now), now)).toEqual({ ...link, alias: "", own: false });
  });

  it("holds the longest address, also one full of backslashes", () => {
    for (const fill of ["a", "\\"]) {
      const start = "https://site.example/?";
      const address = start + fill.repeat(2048 - start.length);
      const kept = packPending({ ...link, address, alias: "a".repeat(50) }, now);
      expect(`pending_link=${kept}`.length).toBeLessThan(3900);
      expect(kept).toMatch(/^[\w-]+$/);
      expect(unpackPending(kept, now)?.address).toBe(address);
    }
  });

  it("ignores one that was changed by hand", () => {
    const since = now.toString(36);
    const good = [link.key, since, "1", "open-day", link.address];
    expect(unpackPending(raw(good.join("\n")), now)).toEqual(link);
    const change = (at: number, to: string) => raw(good.map((part, index) => (index === at ? to : part)).join("\n"));
    for (const bad of [
      undefined, "", "%%%", "abc", "a".repeat(5000), raw(good.slice(1).join("\n")), raw([...good, "more"].join("\n")),
      change(0, "my-key"), change(1, ""), change(1, (now + 60_000).toString(36)), change(3, "a/b"), change(3, "admin"),
      change(4, "javascript:alert(1)"), change(4, "site.example"), change(4, "https://ann:pw@site.example/"),
    ]) {
      expect(unpackPending(bad, now)).toBeNull();
    }
  });
});

describe("the way from the box to the popup", () => {
  it("is a page that signing in may lead back to", () => {
    expect(safeNext(PENDING_PAGE)).toBe(PENDING_PAGE);
    expect(signInPath(PENDING_PAGE)).toBe("/sign-in?next=%2Fdashboard%3Fnew%3Dlink");
  });

  it("makes no link by only opening a page", () => {
    for (const page of ["app/dashboard/page.tsx", "app/dashboard/layout.tsx", "app/sign-in/page.tsx"]) {
      expect(readFileSync(page, "utf8")).not.toMatch(/makePending|makeLink/);
    }
  });
});
