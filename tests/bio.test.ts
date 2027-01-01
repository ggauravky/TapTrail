import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";
import type { PublicPage } from "@/lib/bio/find";
import { cleanText } from "@/lib/bio/limits";
import { checkName, shapeOf } from "@/lib/bio/names";
import { moved } from "@/lib/bio/order";
import { bioHtml } from "@/lib/bio/page";
import { bioBody } from "@/lib/bio/view";
import { RESERVED } from "@/lib/links/code";
import { sourceName, toCopySource } from "@/lib/links/source";
import { codeFrom, pageNameFrom } from "@/lib/reports/reasons";

const APP = "https://taptrail.test";

describe("names of bio pages", () => {
  it.each([["Gokul", "gokul"], [" @maya-k ", "maya-k"], ["a1b", "a1b"], ["x".repeat(30), "x".repeat(30)], ["scunthorpe", "scunthorpe"]])(
    "%s becomes %s",
    (typed, value) => expect(checkName(typed)).toEqual({ ok: true, value }),
  );
  it.each([
    "", "ab", "x".repeat(31), "-maya", "maya-", "ma--ya", "maya k", "ma.ya", "mаya" /* Cyrillic а */, "माया", "me@site.example", "../admin", "maya/x",
    "admin", "ADMIN", "adm1n", "ad-min", "dashboard", "official", "0fficial", "taptrail", "tap-trail-help", "taptrai1",
    "fuck", "fuckyou", "f-u-c-k", "sh1t", "nazi-club", "paypal-login", "paypa1", "g00gle",
  ])("refuses %s", (typed) => expect(checkName(typed).ok).toBe(false));

  it("keeps every reserved word", () => {
    for (const word of RESERVED) expect(checkName(word).ok, word).toBe(false);
  });
  it("sees that two names look the same", () => {
    for (const other of ["GOKUL", "g0kul", "go-kul", "gokuI"]) expect(shapeOf(other), other).toBe(shapeOf("gokul"));
    expect(shapeOf("rnaya")).toBe(shapeOf("maya"));
    expect(shapeOf("gokul2")).not.toBe(shapeOf("gokul"));
  });
});

describe("the public page", () => {
  const item = { code: "abc", title: "Shop", host: "www.shop.example", locked: false, image: false, expiresAt: null, clicks: null };
  const page: PublicPage = { name: "maya", title: null, about: null, photo: null, items: [item] };
  const view = { ...page, photo: null };
  const attack = `"><script>alert(1)</script><img src=x onerror='x'>&`;

  it("never lets text from people become HTML", () => {
    const html = bioHtml({ ...page, title: attack, about: attack, items: [{ ...item, title: attack, host: attack }] }, APP);
    expect(html.match(/<script>/g)).toHaveLength(1); // Our own theme script.
    expect(html).not.toMatch(/<img|onerror='/);
    expect(html).toContain("&#60;script&#62;");
  });
  it("leads to the short link with the source bio, and shows counts only when asked", () => {
    const html = bioBody(view);
    expect(html).toContain('href="/abc?via=bio"');
    expect(html).toContain("<small>shop.example</small>");
    expect(html).not.toMatch(/\bclicks?</);
    expect(bioBody({ ...view, items: [{ ...item, clicks: 1 }] })).toContain("1 click<");
    expect(bioBody({ ...view, items: [{ ...item, clicks: 1234 }] })).toContain("1,234 clicks<");
  });
  it("does not say the same thing twice", () => {
    expect(bioBody({ ...view, items: [{ ...item, title: "shop.example" }] })).not.toContain("<small>");
  });
  it("keeps the address of a locked link to itself", () => {
    const html = bioBody({ ...view, items: [{ ...item, host: null, locked: true }] });
    expect(html).toContain("Needs a password");
    expect(html).not.toContain("shop.example");
  });
  it("has one main part, none in the preview, and is kept out of search engines", () => {
    const html = bioHtml(page, APP);
    expect(html.match(/<main/g)).toHaveLength(1);
    expect(bioBody(view, true)).not.toContain("<main");
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).toContain(`${APP}/p/maya/card`);
    expect(bioBody({ ...view, items: [] })).toContain("No links here yet.");
  });
});

it("moves one entry and nothing else", () => {
  const list = ["a", "b", "c", "d"];
  expect(moved(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
  expect(moved(list, 3, 0)).toEqual(["d", "a", "b", "c"]);
  for (const [from, to] of [[1, 1], [-1, 2], [0, 4], [4, 0]]) expect(moved(list, from, to)).toBe(list);
});

it("removes what nobody can see from a text", () => {
  expect(cleanText("  Maya\u202e \u0000 K\n\n ")).not.toMatch(/[\u202e\u0000]/);
  expect(cleanText("  Maya  ")).toBe("Maya");
});

describe("the source of a click", () => {
  it("is called Bio page, and no new copy can use it", () => {
    expect(sourceName("bio")).toBe("Bio page");
    expect(toCopySource("bio")).toBeNull();
    expect(toCopySource("Bio")).toBeNull();
    expect(toCopySource("whatsapp")).toBe("whatsapp");
  });
});

describe("reporting a page", () => {
  it.each([["@maya", "maya"], [`${APP}/@Maya-K`, "Maya-K"], ["taptrail.test/@maya/", "maya"], [`${APP}/%40maya`, "maya"]])("finds the name in %s", (typed, name) =>
    expect(pageNameFrom(typed, APP)).toBe(name),
  );
  it.each(["maya", `${APP}/maya`, "https://other.example/@maya", "me@site.example", "@", ""])("finds none in %s", (typed) =>
    expect(pageNameFrom(typed, APP)).toBeNull(),
  );
  it("still finds short links", () => expect(codeFrom(`${APP}/maya`, APP)).toBe("maya"));
});

it("serves /@name and /%40name from inside, with the strict browser rules", async () => {
  const config = nextConfig as unknown as { rewrites: () => Promise<{ source: string; destination: string }[]>; headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]> };
  expect(await config.rewrites()).toEqual([{ source: "/@:name", destination: "/p/:name" }, { source: "/%40:name", destination: "/p/:name" }]);
  const rules = await config.headers();
  for (const source of ["/@:name", "/%40:name", "/p/:name"]) {
    const policy = rules.findLast((rule) => rule.source === source)?.headers.find(({ key }) => key === "Content-Security-Policy")?.value;
    expect(policy, source).toBeTruthy();
    expect(policy, source).not.toContain("script-src 'unsafe-inline'");
  }
});
