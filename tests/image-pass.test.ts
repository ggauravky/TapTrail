import { describe, expect, it } from "vitest";
import { hasPass, imageIdOf, passCookie, type Pass } from "@/lib/images/pass";

const secret = "s".repeat(32);
const now = new Date("2026-12-28T12:00:00Z");
const pass: Pass = { imageId: "0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d", passwordHash: "hash" };
const cookie = passCookie(secret, pass, now).split(";")[0];
const later = (seconds: number) => new Date(now.getTime() + seconds * 1000);
const has = (sent: string, { as = pass, at = now, key = secret } = {}) => hasPass(key, as, new Headers({ cookie: sent }), at);

describe("the pass for a protected picture", () => {
  it("works for 5 minutes, also beside other cookies", () => {
    expect(has(cookie)).toBe(true);
    expect(has(`theme=dark; ${cookie}; x=1`)).toBe(true);
    expect(has(`image-pass=${later(60).getTime() / 1000}.${"a".repeat(43)}; ${cookie}`)).toBe(true);
    expect(has(cookie, { at: later(299) })).toBe(true);
    expect(has(cookie, { at: later(300) })).toBe(false);
  });

  it("cannot be stretched, moved or made without the secret", () => {
    const [ends, signed] = cookie.replace("image-pass=", "").split(".");
    expect(has(`image-pass=${Number(ends) + 3600}.${signed}`)).toBe(false);
    expect(has(`not-image-pass=${ends}.${signed}`)).toBe(false);
    expect(has(cookie, { as: { ...pass, imageId: "1b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d" } })).toBe(false);
    expect(has(cookie, { as: { ...pass, passwordHash: "new" } })).toBe(false);
    expect(has(cookie, { as: { ...pass, passwordHash: null } })).toBe(false);
    expect(has(cookie, { key: "t".repeat(32) })).toBe(false);
  });

  it.each(["", "image-pass=", "image-pass=.", `image-pass=1e9.${"a".repeat(43)}`, `image-pass=99999999999.${"é".repeat(43)}`])(
    "is not fooled by %j",
    (sent) => expect(hasPass(secret, pass, { get: () => sent } as unknown as Headers, now)).toBe(false),
  );

  it("shows nothing about the visitor or the password", () => {
    expect(cookie).toMatch(/^image-pass=\d+\.[\w-]{43}$/);
    expect(cookie).not.toContain("hash");
  });
});

describe("which destinations are pictures", () => {
  const app = "https://tap.example";
  it("knows its own, also from a former address", () => {
    expect(imageIdOf(`${app}/i/${pass.imageId}`, app)).toBe(pass.imageId);
    expect(imageIdOf(`https://usetaptrail.vercel.app/i/${pass.imageId}`, app)).toBe(pass.imageId);
  });
  it.each([`https://other.example/i/${pass.imageId}`, `${app}/i/nope`, `${app}/i/${pass.imageId}/image`, app, "no address"])(
    "leaves %s alone",
    (url) => expect(imageIdOf(url, app)).toBeNull(),
  );
});
