import { createHmac, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ id: "" }));
const redisState = vi.hoisted(() => ({ down: false, calls: 0 }));
const background = vi.hoisted((): Promise<unknown>[] => []);

vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => void background.push(task()) }));
vi.mock("next/cache", () => ({ io: async () => {}, revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`redirect ${to}`), { digest: "NEXT_REDIRECT" });
  },
  unstable_rethrow: (error: { digest?: string }) => {
    if (error.digest) throw error;
  },
}));
vi.mock("@/lib/auth", () => ({ requireUserId: async () => who.id, currentUserId: async () => who.id }));
vi.mock("@/lib/security/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/security/rate-limit", () => ({
  allowed: async () => {
    if (redisState.down) throw new Error("ERR max requests limit exceeded");
    return true;
  },
  takeAll: async () => {
    if (redisState.down) throw new Error("ERR max requests limit exceeded");
    return null;
  },
  usedUp: async () => {
    if (redisState.down) throw new Error("ERR max requests limit exceeded");
    return false;
  },
  forget: async () => {},
}));
vi.mock("@/lib/redis", async (load) => {
  const real = await load<typeof import("@/lib/redis")>();
  const fail = async () => {
    throw new Error("ERR max requests limit exceeded");
  };
  const broken = new Proxy({}, { get: (_, name) => (name === "pipeline" ? () => ({ set() {}, exec: fail }) : fail) });
  return {
    ...real,
    redis: () => {
      redisState.calls++;
      return redisState.down ? broken : real.redis();
    },
  };
});

import { GET } from "@/app/[code]/route";
import { POST as clerkWebhook } from "@/app/api/webhooks/clerk/route";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { createLink, updateLink, type FormState } from "@/lib/links/actions";
import { randomCode } from "@/lib/links/code";

const tag = Math.random().toString(36).slice(2, 10);
const OWNER = `test_edges_${tag}`;
const GONE = `test_gone_${tag}`;
const PLACE = "https://example.com/edges";
const settle = () => Promise.all(background.splice(0));

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries({ destination: PLACE, ...values })) data.set(name, value);
  return data;
};
/** Creates a link and returns the id from the redirect, or the form's answer. */
async function submit(values: Record<string, string>): Promise<string | FormState> {
  try {
    return await createLink({}, form(values));
  } catch (error) {
    return /links\/(.+)$/.exec((error as Error).message)![1];
  }
}
const make = (data: object = {}) =>
  db().link.create({
    data: { ownerId: OWNER, code: randomCode(), destination: PLACE, ...data },
    select: { id: true, code: true },
  });
async function open(code: string) {
  const request = new Request(new URL(`/${code}`, env().NEXT_PUBLIC_APP_URL), {
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0.0.0", "x-real-ip": "203.0.113.9" },
  });
  return (await GET(request as never, { params: Promise.resolve({ code }) })).status;
}

beforeAll(async () => {
  await db().user.createMany({ data: [{ id: OWNER }, { id: GONE }] });
});
beforeEach(() => {
  who.id = OWNER;
  redisState.down = false;
});
afterAll(async () => {
  await settle();
  await db().user.deleteMany({ where: { id: { startsWith: "test_", endsWith: tag } } });
  await db().$disconnect();
});

describe("names in any capitals", () => {
  it("open the same link, and the old mixed-case codes still work", async () => {
    const name = `menu-${tag}`;
    expect(typeof (await submit({ alias: name }))).toBe("string");
    for (const typed of [name, name.toUpperCase(), `Menu-${tag}`]) expect(await open(typed)).toBe(302);

    const old = await make({ code: `aB${tag.slice(0, 5)}` });
    expect(await open(old.code)).toBe(302);
    expect(await open(old.code.toLowerCase())).toBe(302);
  });

  it("cannot be taken twice", async () => {
    const old = await make({ code: `Xy${tag.slice(0, 5)}` });
    expect(await submit({ alias: old.code })).toMatchObject({ errors: { alias: expect.stringContaining("taken") } });
    await expect(make({ code: old.code.toUpperCase() })).rejects.toMatchObject({ code: "P2002" });
  });

  it("stop everywhere at once after a change", async () => {
    const link = await make({ code: `Zz${tag.slice(0, 5)}` });
    expect(await open(link.code.toUpperCase())).toBe(302);
    await updateLink(link.id, {}, form({ password: "open sesame" }));
    expect(await open(link.code.toUpperCase())).toBe(200);
  });
});

describe("the same form sent twice", () => {
  it("makes one link, also when both arrive at once", async () => {
    const requestKey = randomUUID();
    const ids = await Promise.all(Array.from({ length: 4 }, () => submit({ requestKey })));
    ids.push(await submit({ requestKey }));
    expect(typeof ids[0]).toBe("string");
    expect(new Set(ids).size).toBe(1);
    expect(await db().link.count({ where: { ownerId: OWNER, requestKey } })).toBe(1);
  });

  it("does not call its own short name taken", async () => {
    const values = { requestKey: randomUUID(), alias: `twice-${tag}` };
    const ids = await Promise.all([submit(values), submit(values)]);
    expect(typeof ids[0]).toBe("string");
    expect(ids[0]).toBe(ids[1]);
  });

  it("still makes two links from two forms, and keeps other people's keys apart", async () => {
    const requestKey = randomUUID();
    const first = await submit({ requestKey });
    expect(await submit({ requestKey: randomUUID() })).not.toBe(first);
    who.id = `test_other_${tag}`;
    expect(await submit({ requestKey })).not.toBe(first);
  });
});

describe("look-alike destinations", () => {
  it("are refused when they are clearly fake, for new and changed links", async () => {
    const fake = { destination: "https://paypa1.com/login", confirmHost: "paypa1.com" };
    expect(await submit(fake)).toMatchObject({ errors: { destination: expect.stringContaining("PayPal") } });
    const link = await make();
    expect((await updateLink(link.id, {}, form(fake))).errors?.destination).toContain("PayPal");
  });

  it("need the owner's confirmation in doubt, and then go to the report queue", async () => {
    const doubtful = { destination: "https://paypal-login.example/" };
    expect(await submit(doubtful)).toMatchObject({ confirmHost: "paypal-login.example" });
    expect(await submit({ ...doubtful, confirmHost: "other.example" })).toMatchObject({ confirmHost: "paypal-login.example" });

    const id = (await submit({ ...doubtful, confirmHost: "paypal-login.example" })) as string;
    expect(typeof id).toBe("string");
    const reports = () => db().report.findMany({ where: { linkId: id } });
    expect(await reports()).toMatchObject([{ reason: "PHISHING", closedAt: null }]);

    // Other settings can change without asking or reporting again.
    expect((await updateLink(id, {}, form({ ...doubtful, tag: "x" }))).ok).toBe(true);
    expect(await reports()).toHaveLength(1);
  });
});

describe("without Redis", () => {
  it("links still open, also limited ones, and changes are found again afterwards", async () => {
    const [plain, limited, off] = [await make(), await make({ clickLimit: 1 }), await make({ disabledAt: new Date() })];
    redisState.down = true;
    expect(await open(plain.code)).toBe(302);
    // Later visits don't wait for Redis at all.
    const calls = redisState.calls;
    await settle();
    const afterFirst = redisState.calls;
    expect(await open(plain.code)).toBe(302);
    expect(await open(limited.code)).toBe(302);
    expect(await open(limited.code)).toBe(410);
    expect(await open(off.code)).toBe(404);
    expect(redisState.calls).toBe(afterFirst);
    expect(calls).toBeGreaterThan(0);
    await settle();
    expect((await db().link.findUniqueOrThrow({ where: { id: plain.id } })).totalClicks).toBe(2);

    redisState.down = false;
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 31_000 });
    try {
      expect(await open(plain.code)).toBe(302);
      expect(redisState.calls).toBeGreaterThan(afterFirst);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a deleted account", () => {
  const SECRET = `whsec_${Buffer.from("test-signing-secret-0123456789ab").toString("base64")}`;
  function send(event: object, { secret = SECRET, at = Date.now() } = {}) {
    const [id, time, body] = [`msg_${randomUUID()}`, String(Math.floor(at / 1000)), JSON.stringify(event)];
    const signature = createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${id}.${time}.${body}`).digest("base64");
    return clerkWebhook(
      new Request("https://taptrail.example/api/webhooks/clerk", {
        method: "POST",
        headers: { "svix-id": id, "svix-timestamp": time, "svix-signature": `v1,${signature}`, "content-type": "application/json" },
        body,
      }) as never,
    );
  }
  const deleted = (id: string) => ({ type: "user.deleted", object: "event", data: { id, object: "user", deleted: true } });

  it("keeps its links unless the message is really from Clerk", async () => {
    const link = await make({ ownerId: GONE });
    vi.stubEnv("CLERK_WEBHOOK_SIGNING_SECRET", "");
    expect((await send(deleted(GONE))).status).toBe(503);
    vi.stubEnv("CLERK_WEBHOOK_SIGNING_SECRET", SECRET);
    const wrong = `whsec_${Buffer.from("another-secret-0123456789abcdefg").toString("base64")}`;
    expect((await send(deleted(GONE), { secret: wrong })).status).toBe(400);
    expect((await send(deleted(GONE), { at: Date.now() - 3_600_000 })).status).toBe(400);
    expect((await send({ type: "user.updated", object: "event", data: { id: GONE } })).status).toBe(204);
    expect(await open(link.code)).toBe(302);
  });

  it("stops cached, limited and new links, and leaves other people's alone", async () => {
    const [cached, limited, other] = [
      await make({ ownerId: GONE }),
      await make({ ownerId: GONE, clickLimit: 5 }),
      await make(),
    ];
    for (const link of [cached, limited, other]) expect(await open(link.code)).toBe(302);
    expect((await send(deleted(GONE))).status).toBe(204);
    expect((await send(deleted(GONE))).status).toBe(204);
    expect(await open(cached.code)).toBe(404);
    expect(await open(limited.code)).toBe(404);
    expect(await open(other.code)).toBe(302);

    who.id = GONE;
    expect(await submit({})).toMatchObject({ message: expect.stringContaining("deleted") });
    expect((await updateLink(cached.id, {}, form({}))).message).toContain("deleted");
  });

  it("is tried again when the cache could not be cleared", async () => {
    const id = `test_late_${tag}`;
    await db().user.create({ data: { id } });
    const link = await make({ ownerId: id });
    redisState.down = true;
    expect((await send(deleted(id))).status).toBe(500);
    redisState.down = false;
    expect((await send(deleted(id))).status).toBe(204);
    expect(await open(link.code)).toBe(404);
  });
});
