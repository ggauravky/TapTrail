import { beforeEach, describe, expect, it, vi } from "vitest";
import { jwks, makeToken, stranger } from "./token-kit";

const RESOURCE = "https://taptrail.test/api/mcp";
const ISSUER = "https://taptrail.test/api/auth";
const read = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock("@/lib/identity", () => ({ identity: () => ({ api: { getJwks: read } }) }));

/** The keys are remembered between requests, so every test starts with a fresh copy. */
const load = () => import("@/lib/mcp/token");

beforeEach(() => {
  vi.resetModules();
  vi.useRealTimers();
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://taptrail.test");
  read.mockReset().mockImplementation(async () => jwks);
});

describe("checking a token", () => {
  it("accepts a good one and keeps only our permissions", async () => {
    const { checkToken } = await load();
    expect(await checkToken(makeToken(RESOURCE))).toEqual({
      userId: "user_1",
      clientId: "client_1",
      scopes: ["links:read", "links:write"],
    });
  });

  it("reads an audience from a list", async () => {
    const { checkToken } = await load();
    const claims = { scope: "links:read profile", aud: ["https://other.test", RESOURCE] };
    expect(await checkToken(makeToken(RESOURCE, { claims }))).toMatchObject({ scopes: ["links:read"] });
  });

  it("gives no permission that the token does not name", async () => {
    const { checkToken } = await load();
    for (const scope of ["openid profile email", "links:readwrite", "LINKS:READ", undefined]) {
      expect(await checkToken(makeToken(RESOURCE, { claims: { scope } }))).toMatchObject({ scopes: [] });
    }
  });

  const hour = 3600;
  const now = Math.floor(Date.now() / 1000);
  it.each([
    ["for another service", { claims: { aud: "https://other.test/api/mcp" } }],
    ["for our site, but not for the assistant address", { claims: { aud: "https://taptrail.test" } }],
    ["for a longer address", { claims: { aud: `${RESOURCE}/more` } }],
    ["without an audience", { claims: { aud: undefined } }],
    ["with an empty audience", { claims: { aud: "" } }],
    ["with an empty list of audiences", { claims: { aud: [] } }],
    ["from another issuer", { claims: { iss: "https://accounts.example.com" } }],
    ["without an issuer", { claims: { iss: undefined } }],
    ["not valid yet", { claims: { nbf: now + hour, iat: now + hour, exp: now + 2 * hour } }],
    ["without an end", { claims: { exp: undefined } }],
    ["for a machine, not a person", { claims: { sub: "mch_1" } }],
    ["without a person", { claims: { sub: undefined } }],
    ["without an app", { claims: { azp: undefined } }],
    ["signed by someone else", { key: stranger }],
    ["signed with an unknown key", { header: { kid: "ins_2" } }],
    ["that is a website session", { header: { typ: "JWT" } }],
    ["without a kind", { header: { typ: undefined } }],
    ["that says it needs no signature", { header: { alg: "none" } }],
    ["that asks for a shared secret", { header: { alg: "HS256" } }],
  ])("refuses one %s", async (_, change) => {
    const { checkToken } = await load();
    expect(await checkToken(makeToken(RESOURCE, change))).toBe("wrong");
  });

  it("refuses one that was changed after signing", async () => {
    const { checkToken } = await load();
    const [head, , sign] = makeToken(RESOURCE).split(".");
    const [, body] = makeToken(RESOURCE, { claims: { sub: "user_2" } }).split(".");
    expect(await checkToken(`${head}.${body}.${sign}`)).toBe("wrong");
    expect(await checkToken(`${head}.${body}.`)).toBe("wrong");
    expect(await checkToken("a.b.c")).toBe("wrong");
    expect(await checkToken("oat_abc")).toBe("wrong");
  });

  it("tells an expired one apart, but only if it was good", async () => {
    const { checkToken } = await load();
    const claims = { iat: now - 2 * hour, nbf: now - 2 * hour, exp: now - hour };
    expect(await checkToken(makeToken(RESOURCE, { claims }))).toBe("expired");
    expect(await checkToken(makeToken(RESOURCE, { claims, key: stranger }))).toBe("wrong");
    expect(await checkToken(makeToken(RESOURCE, { claims: { ...claims, iss: "https://evil.test" } }))).toBe("wrong");
  });
});

describe("the keys of the sign-in server", () => {
  it("are read once, also for many requests at the same time", async () => {
    const { checkToken } = await load();
    await Promise.all(Array.from({ length: 20 }, () => checkToken(makeToken(RESOURCE))));
    await checkToken(makeToken(RESOURCE));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("are not asked for again by made-up key names", async () => {
    const { checkToken } = await load();
    for (let i = 0; i < 30; i++) await checkToken(makeToken(RESOURCE, { header: { kid: `made-up-${i}` } }));
    expect(read.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("are read again after a while, and a new key then works", async () => {
    const { checkToken } = await load();
    read.mockImplementationOnce(async () => ({ keys: [{ ...jwks.keys[0], kid: "ins_0" }] }));
    expect(await checkToken(makeToken(RESOURCE))).toBe("wrong");
    vi.useFakeTimers({ now: Date.now() + 61_000, toFake: ["Date"] });
    expect(await checkToken(makeToken(RESOURCE))).toMatchObject({ userId: "user_1" });
  });

  it("stay in use while they cannot be read, and a first failure is never called a wrong token", async () => {
    const { checkToken } = await load();
    read.mockRejectedValueOnce(new Error("database away"));
    await expect(checkToken(makeToken(RESOURCE))).rejects.toThrow();
    expect(await checkToken(makeToken(RESOURCE))).toMatchObject({ userId: "user_1" });
    read.mockRejectedValue(new Error("database away"));
    vi.useFakeTimers({ now: Date.now() + 6 * 60_000, toFake: ["Date"] });
    expect(await checkToken(makeToken(RESOURCE))).toMatchObject({ userId: "user_1" });
  });
});

describe("telling a token from a key", () => {
  it("never takes an API key for a token", async () => {
    const { readToken } = await import("@/lib/mcp/read-token");
    const key = `tt_${"a".repeat(43)}`;
    for (const header of [key, `Bearer ${key}`, `bearer  ${key} `, "Bearer", "", "Basic a.b.c", "a.b.c"]) {
      expect(readToken(header)).toBeNull();
    }
    expect(readToken("Bearer aa.bb-_.cc")).toBe("aa.bb-_.cc");
    expect(readToken("Bearer oat_abc")).toBe("oat_abc");
  });
});

describe("the discovery page", () => {
  it("names our address, the sign-in server and only two permissions", async () => {
    const { challenge, resourceMetadata } = await import("@/lib/mcp/oauth");
    expect(resourceMetadata()).toMatchObject({
      resource: RESOURCE,
      authorization_servers: [ISSUER],
      scopes_supported: ["links:read", "links:write"],
    });
    expect(challenge()).toBe(
      'Bearer realm="TapTrail", scope="links:read links:write", resource_metadata="https://taptrail.test/.well-known/oauth-protected-resource/api/mcp"',
    );
    expect(challenge("invalid_token")).toContain('error="invalid_token"');
  });

  it("follows the settings to a new domain", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://go.example.com/");
    const { resourceMetadata } = await import("@/lib/mcp/oauth");
    expect(resourceMetadata()).toMatchObject({
      resource: "https://go.example.com/api/mcp",
      authorization_servers: ["https://go.example.com/api/auth"],
    });
  });
});
