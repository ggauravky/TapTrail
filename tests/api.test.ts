import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: () => ({}) }));
import { fromRefusal, problems } from "@/lib/api/answers";
import { openapi } from "@/lib/api/openapi";
import { changeSchema, listSchema, newLinkSchema, statsSchema } from "@/lib/api/schemas";
import { API_PREFIX, newKey, readApiKey, readKey } from "@/lib/keys/key";
import { scrub } from "@/lib/sentry/scrub";

describe("keys", () => {
  it("never work in place of each other", () => {
    const api = newKey(API_PREFIX);
    const mcp = newKey();
    expect(readApiKey(`Bearer ${api}`)).toBe(api);
    expect(readKey(`Bearer ${api}`)).toBeNull();
    expect(readKey(api)).toBeNull();
    expect(readApiKey(`Bearer ${mcp}`)).toBeNull();
    for (const wrong of [api, `Basic ${api}`, `Bearer ${api}x`, "Bearer ", "", null]) expect(readApiKey(wrong), String(wrong)).toBeNull();
  });
  it("never reach error reports", () => expect(scrub(`failed with ${newKey(API_PREFIX)} and ${newKey()}`)).toBe("failed with ttapi_[key] and tt_[key]"));
});

describe("what the API accepts", () => {
  it("refuses fields it does not know, and says which", () => {
    const wrong = newLinkSchema.safeParse({ destination: "https://a.example", tagz: [] });
    expect(wrong.error?.issues[0]).toMatchObject({ code: "unrecognized_keys", keys: ["tagz"] });
  });
  it.each([[{}], [[]], ["x"], [null], [{ destination: 5 }], [{ destination: "https://a.example", tags: "x" }], [{ destination: "https://a.example", click_limit: 1.5 }], [{ destination: "https://a.example", campaign_id: "x" }]])("refuses %j as a new link", (sent) =>
    expect(newLinkSchema.safeParse(sent).success).toBe(false));
  it("needs at least one change, and tells null from left out", () => {
    expect(changeSchema.safeParse({}).success).toBe(false);
    expect(changeSchema.parse({ expires_at: null })).toEqual({ expires_at: null });
  });
  it("reads queries", () => {
    expect(listSchema.parse({})).toMatchObject({ limit: 20 });
    expect(listSchema.safeParse({ limit: "101" }).success).toBe(false);
    expect(listSchema.safeParse({ limit: "x" }).success).toBe(false);
    expect(statsSchema.parse({ days: "7" })).toEqual({ days: 7 });
    expect(statsSchema.safeParse({ days: "8" }).success).toBe(false);
  });
});

it("turns refusals into codes that stay the same", () => {
  expect(fromRefusal({ errors: { alias: "This name is taken. Choose another." } })).toMatchObject({ status: 409, body: { error: { code: "name_taken", field: "name" } } });
  expect(fromRefusal({ errors: { expiresAt: "Choose a time in the future." } })).toMatchObject({ status: 422, body: { error: { code: "invalid", field: "expires_at" } } });
  expect(fromRefusal({ confirmHost: "paypa1.example" })).toMatchObject({ status: 422, body: { error: { code: "confirm_on_website" } } });
  expect(fromRefusal({ message: "x" }, true)).toMatchObject({ status: 429, headers: { "Retry-After": "3600" } });
});

describe("the OpenAPI file", () => {
  const spec = openapi("https://taptrail.test");
  const methods = ["get", "post", "patch", "delete"] as const;
  it("lists every route and method, and nothing else", () => {
    const found: string[] = [];
    const walk = (folder: string) => {
      for (const name of readdirSync(folder)) {
        const path = `${folder}/${name}`;
        if (statSync(path).isDirectory()) walk(path);
        else if (name === "route.ts" && !folder.includes("...") && !folder.endsWith("openapi.json")) {
          const source = readFileSync(path, "utf8");
          for (const method of methods) if (source.includes(`export const ${method.toUpperCase()} `)) found.push(`${method} ${folder.replace("app/api/v1", "").replaceAll(/\[(\w+)\]/g, "{$1}")}`);
        }
      }
    };
    expect(existsSync("app/api/v1")).toBe(true);
    walk("app/api/v1");
    const listed = Object.entries(spec.paths).flatMap(([path, item]) => methods.filter((method) => method in item).map((method) => `${method} ${path}`));
    expect(listed.toSorted()).toEqual(found.toSorted());
  });
  it("has every reference it names, and every status the API uses", () => {
    const text = JSON.stringify(spec);
    for (const [, name] of text.matchAll(/#\/components\/schemas\/(\w+)/g)) expect(spec.components.schemas, name).toHaveProperty(name);
    for (const status of new Set(Object.values(problems))) expect(text, String(status)).toContain(`"${status}":{"description"`);
  });
  it("accepts the same fields as the server", () => {
    expect(Object.keys(spec.components.schemas.NewLink.properties).toSorted()).toEqual(Object.keys(newLinkSchema.shape).toSorted());
    for (const name of Object.keys(spec.components.schemas.LinkChange.properties)) expect(changeSchema.safeParse({ [name]: {} }).error?.issues[0].code, name).not.toBe("unrecognized_keys");
  });
});
