import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: null as string | null }));
const tag = vi.hoisted(() => Math.random().toString(36).slice(2, 10));
const limit = vi.hoisted(() => ({ blocked: "" }));
/** Stands in for Cloudinary. tests/cloudinary.dbtest.ts asks the real one. */
const store = vi.hoisted(() => ({ files: new Map<string, Uint8Array>(), down: false }));

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void task() }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.61" }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (to: string) => {
    throw Object.assign(new Error(`redirect ${to}`), { digest: "NEXT_REDIRECT" });
  },
  unstable_rethrow: (error: { digest?: string }) => {
    if (error.digest) throw error;
  },
}));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/rate-limit", async (load) => ({
  ...(await load<typeof import("@/lib/security/rate-limit")>()),
  allowed: async (rule: string) => rule !== limit.blocked,
  usedUp: async () => false,
  takeAll: async (rules: string[]) => rules.find((rule) => rule === limit.blocked) ?? null,
  forget: async () => {},
}));
vi.mock("@/lib/images/limits", async (load) => ({
  ...(await load<typeof import("@/lib/images/limits")>()),
  IMAGES_PER_USER: 20,
  imagesOn: () => true,
}));
vi.mock("@/lib/images/cloudinary", async (load) => {
  const answer = () => {
    if (store.down) throw new Error("down");
  };
  return {
    ...(await load<typeof import("@/lib/images/cloudinary")>()),
    uploadImage: async (bytes: Uint8Array, publicId: string) => {
      answer();
      store.files.set(publicId, bytes);
      return { publicId, width: 64, height: 48, bytes: bytes.length };
    },
    fetchImage: async (publicId: string) => {
      answer();
      const file = store.files.get(publicId);
      if (!file) throw new Error("no file");
      return new Response(file.slice()).body;
    },
    destroyImage: async (publicId: string) => {
      answer();
      store.files.delete(publicId);
    },
  };
});
vi.mock("@clerk/nextjs/server", () => {
  const user = (id: string) => ({
    id,
    createdAt: Date.now(),
    primaryEmailAddress: { emailAddress: `${id}@site.example` },
    emailAddresses: [{ emailAddress: `${id}@site.example`, verification: { status: "verified" } }],
  });
  return {
    auth: async () => ({ userId: who.id }),
    clerkClient: async () => ({
      users: {
        getUser: async (id: string) => user(id),
        getUserList: async ({ userId = [] }: { userId?: string[] }) => ({ data: userId.map(user), totalCount: userId.length }),
      },
    }),
  };
});

import { GET as openCode } from "@/app/[code]/route";
import { GET as preview } from "@/app/api/images/[id]/route";
import { POST } from "@/app/api/images/route";
import { GET as open, POST as submit } from "@/app/[code]/route";
import { GET as page } from "@/app/i/[id]/route";
import { GET as picture } from "@/app/i/[id]/image/route";
import { deleteLink, eraseImage, setLinkBlocked, setUserBlocked, undeleteLink } from "@/lib/admin/actions";
import { listActions } from "@/lib/admin/queries";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import type { ImageState } from "@/lib/images/create";
import { deleteLinks, setLinkActive, updateLink } from "@/lib/links/actions";
import { linkItems } from "@/lib/links/queries";
import { jpg, png } from "./image-kit";

const ADMIN = `test_img_admin_${tag}`;
const OWNER = `test_img_owner_${tag}`;
const OTHER = `test_img_other_${tag}`;
/** Has room of its own, because an account may only hold a few pictures here. */
const GUARD = `test_img_guard_${tag}`;
const as = (id: string | null) => void (who.id = id);
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const at = (path: string, headers: Record<string, string> = {}) =>
  new Request(new URL(path, env().NEXT_PUBLIC_APP_URL), {
    headers: { "x-real-ip": "203.0.113.8", "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/140.0.0.0", ...headers },
  });

async function send(file: Uint8Array<ArrayBuffer> | null, values: Record<string, string> = {}, headers: Record<string, string> = {}) {
  const data = new FormData();
  if (file) data.set("image", new Blob([file], { type: "image/png" }), "photo.png");
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  const sent = new Request(new URL("/api/images", env().NEXT_PUBLIC_APP_URL), { method: "POST", body: data });
  const body = await sent.arrayBuffer();
  const reply = await POST(
    new Request(sent.url, {
      method: "POST",
      body,
      headers: { "content-type": sent.headers.get("content-type") ?? "", "content-length": String(body.byteLength), ...headers },
    }),
  );
  return { status: reply.status, ...((await reply.json()) as ImageState) };
}
async function make(values: Record<string, string> = {}) {
  const { id } = await send(png, values);
  const link = await db().link.findUniqueOrThrow({ where: { id }, include: { image: true } });
  return { id: link.id, code: link.code, destination: link.destination, image: link.image! };
}
/** What a visitor gets: status of the page, and of the picture itself. */
const seen = async (id: string, cookie = "") => [
  (await page(at(`/i/${id}`, { cookie }), context(id))).status,
  (await picture(at(`/i/${id}/image`, { cookie }), context(id))).status,
];
const byCode = (code: string) => ({ params: Promise.resolve({ code }) });
const visit = (code: string) => open(at(`/${code}`) as never, byCode(code));
const enter = (code: string, password: string, visitId: string = crypto.randomUUID()) =>
  submit(
    new Request(at(`/${code}`), { method: "POST", body: new URLSearchParams({ password, visit: visitId }) }) as never,
    byCode(code),
  );
/** What the browser would send back after this reply. */
const kept = (reply: Response) => reply.headers.get("set-cookie")?.split(";")[0] ?? "";

beforeAll(async () => {
  env().ADMIN_EMAILS = `${ADMIN}@site.example`;
  await db().user.createMany({ data: [OWNER, OTHER, GUARD].map((id) => ({ id })) });
});
beforeEach(() => {
  as(OWNER);
  limit.blocked = "";
  store.down = false;
});
afterAll(async () => {
  await db().adminAction.deleteMany({ where: { adminId: ADMIN } });
  await db().user.deleteMany({ where: { id: { in: [OWNER, OTHER, GUARD, ADMIN] } } });
});

describe("making an image link", () => {
  it("stores the picture and leads the short link to its page", async () => {
    const link = await make({ title: "Menu", alias: `img-${tag}`, tag: "food" });
    expect(link.code).toBe(`img-${tag}`);
    expect(link.destination).toBe(new URL(`/i/${link.image.id}`, env().NEXT_PUBLIC_APP_URL).href);
    const opened = await openCode(at(`/${link.code}`), { params: Promise.resolve({ code: link.code }) });
    expect([opened.status, opened.headers.get("location")]).toEqual([302, link.destination]);
    expect(await seen(link.image.id)).toEqual([200, 200]);
    expect((await linkItems(OWNER)).find((item) => item.id === link.id)?.image).toEqual({ id: link.image.id, title: "Menu" });
  });

  it("needs someone signed in, from TapTrail's own page", async () => {
    as(null);
    expect((await send(png)).status).toBe(401);
    as(OWNER);
    expect((await send(png, {}, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  });

  it("judges the bytes, not the name or type", async () => {
    const page = new TextEncoder().encode("<!doctype html><script>alert(1)</script>".padEnd(100)) as Uint8Array<ArrayBuffer>;
    const files = store.files.size;
    expect((await send(page)).errors?.image).toContain("JPG, PNG or WebP");
    expect((await send(null)).errors?.image).toBe("Choose a picture.");
    expect((await send(png, {}, { "content-length": "9999999" })).status).toBe(413);
    expect(store.files.size).toBe(files);
  });

  it("makes one link when the form arrives twice", async () => {
    const requestKey = crypto.randomUUID();
    const files = store.files.size;
    const [a, b] = await Promise.all([send(png, { requestKey }), send(png, { requestKey })]);
    expect(a.id).toBe(b.id);
    expect((await send(png, { requestKey })).id).toBe(a.id);
    expect(store.files.size).toBe(files + 1);
    expect(await seen((await db().linkImage.findUniqueOrThrow({ where: { linkId: a.id } })).id)).toEqual([200, 200]);
  });

  it("leaves no file behind when the name is taken", async () => {
    const files = store.files.size;
    expect((await send(png, { alias: `img-${tag}` })).errors?.alias).toContain("taken");
    expect(store.files.size).toBe(files);
  });

  it("keeps to its limits and says so", async () => {
    limit.blocked = "imageDay";
    expect((await send(png)).message).toContain("30 images");
    limit.blocked = "createMinute";
    expect((await send(png)).message).toContain("Wait a minute");
    limit.blocked = "";
    await db().user.update({ where: { id: OTHER }, data: { blockedAt: new Date() } });
    as(OTHER);
    expect((await send(png)).message).toContain("blocked your account");
    await db().user.update({ where: { id: OTHER }, data: { blockedAt: null } });
    // Their own account, so the other tests still have room.
    for (let i = 0; i < 20; i++) expect((await send(jpg)).ok).toBe(true);
    expect((await send(jpg)).message).toContain("limit of 20 images");
  });

  it("says clearly when the image service is down", async () => {
    store.down = true;
    expect((await send(png)).message).toContain("image service does not answer");
    store.down = false;
    const link = await make();
    store.down = true;
    expect(await seen(link.image.id)).toEqual([200, 503]);
  });
});

describe("a closed link", () => {
  it.each<[string, (id: string) => Promise<unknown>, number]>([
    ["turned off", (id) => setLinkActive(id, false), 404],
    ["deleted", (id) => deleteLinks([id]), 404],
    ["expired", (id) => db().link.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } }), 410],
    ["disabled by an admin", async (id) => (as(ADMIN), setLinkBlocked(id, true)), 404],
    ["deleted by an admin", async (id) => (as(ADMIN), deleteLink(id, "Not allowed")), 404],
  ])("%s shows neither page nor picture", async (_, close, status) => {
    const link = await make();
    expect(await seen(link.image.id)).toEqual([200, 200]);
    await close(link.id);
    expect(await seen(link.image.id)).toEqual([status, 404]);
  });

  it("shows nothing once its owner is blocked, and works again after", async () => {
    const link = await db().link.findFirstOrThrow({ where: { code: `img-${tag}` }, include: { image: true } });
    as(ADMIN);
    await setUserBlocked(OWNER, true);
    expect(await seen(link.image!.id)).toEqual([404, 404]);
    await setUserBlocked(OWNER, false);
    expect(await seen(link.image!.id)).toEqual([200, 200]);
  });

  it("keeps its file, so an admin can bring it back", async () => {
    const link = await make();
    await deleteLinks([link.id]);
    expect(store.files.has(link.image.publicId)).toBe(true);
    as(ADMIN);
    expect((await undeleteLink(link.id)).ok).toBe(true);
    expect(await seen(link.image.id)).toEqual([200, 200]);
  });
});

describe("a picture behind a password or click limit", () => {
  beforeEach(() => as(GUARD));

  it("stays shut at both addresses until the password is right", async () => {
    const { code, image } = await make({ password: "open sesame" });
    expect(await seen(image.id)).toEqual([403, 403]);

    const asked = await visit(code);
    expect([asked.status, kept(asked)]).toEqual([200, ""]);
    const wrong = await enter(code, "not this one");
    expect([wrong.status, kept(wrong)]).toEqual([403, ""]);

    const right = await enter(code, "open sesame");
    expect([right.status, right.headers.get("location")]).toEqual([303, `/i/${image.id}`]);
    expect(right.headers.get("set-cookie")).toMatch(
      new RegExp(`^image-pass=\\d+\\.[\\w-]{43}; Path=/i/${image.id}; Max-Age=300; HttpOnly; Secure; SameSite=Lax$`),
    );
    expect(await seen(image.id, kept(right))).toEqual([200, 200]);
  });

  it("shows the way back instead of the picture, and never the title", async () => {
    const { code, image } = await make({ password: "open sesame", title: "Surprise party" });
    const reply = await page(at(`/i/${image.id}`), context(image.id));
    const html = await reply.text();
    expect(html).toContain(`href="/${code}"`);
    expect(html).not.toContain("Surprise party");
    expect([reply.headers.get("location"), reply.headers.get("cache-control")]).toEqual([null, "private, no-store"]);
  });

  it("lets in exactly as many visitors as the limit allows", async () => {
    const { id, code, image } = await make({ clickLimit: "1" });
    expect(await seen(image.id)).toEqual([403, 403]);
    const first = await visit(code);
    expect([first.status, first.headers.get("location")]).toEqual([302, `/i/${image.id}`]);
    expect(await seen(image.id, kept(first))).toEqual([200, 200]);
    const second = await visit(code);
    expect([second.status, kept(second)]).toEqual([410, ""]);
    expect(await seen(image.id)).toEqual([403, 403]);
    // Looking at the page and the picture is not another click.
    expect((await db().link.findUniqueOrThrow({ where: { id } })).totalClicks).toBe(1);
  });

  it("gives bots no pass", async () => {
    const { code, image } = await make({ clickLimit: "5" });
    const reply = await open(at(`/${code}`, { "user-agent": "WhatsApp/2.23" }) as never, byCode(code));
    expect([reply.status, kept(reply)]).toEqual([200, ""]);
    expect(await reply.text()).not.toContain(image.id);
  });

  it("does not open another picture with the pass", async () => {
    const [one, other] = [await make({ clickLimit: "5" }), await make({ clickLimit: "5" })];
    const cookie = kept(await visit(one.code));
    expect(await seen(one.image.id, cookie)).toEqual([200, 200]);
    expect(await seen(other.image.id, cookie)).toEqual([403, 403]);
  });

  it("ends the pass when the password changes, the time is up or the link closes", async () => {
    const { id, code, image } = await make({ password: "open sesame" });
    const cookie = kept(await enter(code, "open sesame"));
    expect(await seen(image.id, cookie)).toEqual([200, 200]);

    vi.useFakeTimers({ now: Date.now() + 5 * 60_000 + 1000, toFake: ["Date"] });
    expect(await seen(image.id, cookie)).toEqual([403, 403]);
    vi.useRealTimers();

    const { passwordHash } = await db().link.findUniqueOrThrow({ where: { id } });
    await db().link.update({ where: { id }, data: { passwordHash: `${passwordHash}x` } });
    expect(await seen(image.id, cookie)).toEqual([403, 403]);
    await db().link.update({ where: { id }, data: { passwordHash } });
    expect(await seen(image.id, cookie)).toEqual([200, 200]);
    await setLinkActive(id, false);
    expect(await seen(image.id, cookie)).toEqual([404, 404]);
  });

  it("closes an open picture as soon as it gets a password", async () => {
    const { id, image } = await make();
    expect(await seen(image.id)).toEqual([200, 200]);
    const data = new FormData();
    data.set("password", "open sesame");
    expect((await updateLink(id, {}, data)).ok).toBe(true);
    expect(await seen(image.id)).toEqual([403, 403]);
  });

  it("gives a second press within a minute a pass too, as one click", async () => {
    const { id, code, image } = await make({ password: "open sesame", clickLimit: "1" });
    const visitId = crypto.randomUUID();
    await enter(code, "open sesame", visitId);
    const again = await enter(code, "open sesame", visitId);
    expect(again.status).toBe(303);
    expect(await seen(image.id, kept(again))).toEqual([200, 200]);
    expect((await db().link.findUniqueOrThrow({ where: { id } })).totalClicks).toBe(1);
  });

  it("changes nothing for open pictures and for protected web links", async () => {
    const free = await make();
    const reply = await visit(free.code);
    expect([reply.status, reply.headers.get("location"), reply.headers.get("set-cookie")]).toEqual([302, free.destination, null]);
    const web = await db().link.create({
      data: { ownerId: GUARD, code: `imgweb${tag}`.slice(0, 20), destination: "https://example.com/a", clickLimit: 5 },
    });
    const away = await visit(web.code);
    expect([away.status, away.headers.get("location"), away.headers.get("set-cookie")]).toEqual([302, "https://example.com/a", null]);
  });
});

describe("access", () => {
  it("shows the preview to the owner and to admins only", async () => {
    const { id, image } = await make();
    const status = async (user: string | null) => (as(user), (await preview(at(`/api/images/${image.id}`), context(image.id))).status);
    expect([await status(OWNER), await status(OTHER), await status(null), await status(ADMIN)]).toEqual([200, 404, 401, 200]);
    as(OWNER);
    await deleteLinks([id]);
    expect([await status(OWNER), await status(ADMIN)]).toEqual([404, 200]);
  });

  it("is never kept by a browser and never shown on other sites", async () => {
    const { image } = await make();
    const reply = await picture(at(`/i/${image.id}/image`), context(image.id));
    expect(reply.headers.get("cache-control")).toBe("private, no-store");
    expect(reply.headers.get("x-robots-tag")).toContain("noindex");
    const elsewhere = await picture(at(`/i/${image.id}/image`, { "sec-fetch-site": "cross-site" }), context(image.id));
    expect(elsewhere.status).toBe(403);
  });

  it("finds nothing under wrong ids", async () => {
    expect(await seen(crypto.randomUUID())).toEqual([404, 404]);
    expect(await seen("../../etc")).toEqual([404, 404]);
  });

  it("changes settings but never the address", async () => {
    const link = await make();
    const data = new FormData();
    data.set("destination", "https://example.com/elsewhere");
    data.set("tag", "spring");
    expect((await updateLink(link.id, {}, data)).ok).toBe(true);
    const now = await db().link.findUniqueOrThrow({ where: { id: link.id } });
    expect([now.destination, now.tags]).toEqual([link.destination, ["spring"]]);
  });
});

describe("erasing for good", () => {
  it("is for admins, with a reason, and is logged", async () => {
    const link = await make();
    await expect(eraseImage(link.id, "Harmful picture")).rejects.toThrow("404");
    as(ADMIN);
    expect((await eraseImage(link.id, " ")).message).toContain("reason");
    expect(store.files.has(link.image.publicId)).toBe(true);
    expect((await eraseImage(link.id, "Harmful picture")).ok).toBe(true);
    expect(store.files.has(link.image.publicId)).toBe(false);
    expect(await seen(link.image.id)).toEqual([404, 404]);
    expect((await preview(at(`/api/images/${link.image.id}`), context(link.image.id))).status).toBe(404);
    const { rows } = await listActions("");
    expect(rows.find((row) => row.targetId === link.id)).toMatchObject({ action: "image.erase", reason: "Harmful picture" });
    expect((await undeleteLink(link.id)).message).toContain("erased for good");
    expect((await eraseImage(link.id, "Again")).message).toContain("already");
  });

  it("claims nothing when Cloudinary does not answer", async () => {
    const link = await make();
    as(ADMIN);
    store.down = true;
    const reply = await eraseImage(link.id, "Harmful picture");
    expect([reply.ok, reply.message]).toEqual([false, expect.stringContaining("still there")]);
    expect((await db().linkImage.findUniqueOrThrow({ where: { id: link.image.id } })).erasedAt).toBeNull();
  });
});
