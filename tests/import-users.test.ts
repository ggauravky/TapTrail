import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type ClerkUser, type Existing, hostOf, makePlan, mask } from "@/scripts/import-clerk-users";

const nothing: Existing = { people: [], google: [], deleted: [] };

type Options = { email?: string; status?: string; google?: string | null; googleEmail?: string; googleStatus?: string; more?: string[] };

function person(id: string, options: Options = {}): ClerkUser {
  const { email = `${id}@gmail.com`, status = "verified", google = null, googleStatus = "verified", more = [] } = options;
  return {
    id: `user_${id}`,
    first_name: "Ann",
    last_name: "Lee",
    created_at: 1_700_000_000_000,
    primary_email_address_id: "e0",
    email_addresses: [
      ...more.map((address, index) => ({ id: `e${index + 1}`, email_address: address, verification: { status: "verified" } })),
      { id: "e0", email_address: email, verification: { status } },
    ],
    external_accounts: google
      ? [
          {
            provider: "oauth_google",
            provider_user_id: google,
            email_address: options.googleEmail ?? email,
            avatar_url: "https://lh3.googleusercontent.com/a/x",
            verification: { status: googleStatus },
          },
        ]
      : [],
  };
}

const reasons = (users: ClerkUser[], existing = nothing) => makePlan(users, existing).skipped.map((item) => item.reason);

describe("importing people from Clerk", () => {
  it("keeps the ID and connects the Google account by its lasting ID", () => {
    const plan = makePlan([person("a", { google: "111" })], nothing);
    expect(plan.people).toEqual([
      {
        id: "user_a",
        name: "Ann Lee",
        email: "a@gmail.com",
        image: "https://lh3.googleusercontent.com/a/x",
        createdAt: new Date(1_700_000_000_000),
      },
    ]);
    expect(plan.google).toEqual([{ userId: "user_a", accountId: "111" }]);
    expect(plan.byEmail).toEqual([]);
    expect(plan.skipped).toEqual([]);
  });

  it("copies and lists people who are known only by a verified email", () => {
    const plan = makePlan([person("a", { email: "Ann@Example.com" })], nothing);
    expect(plan.people[0].email).toBe("ann@example.com");
    expect(plan.google).toEqual([]);
    expect(plan.byEmail).toEqual([{ id: "user_a", email: "ann@example.com" }]);
  });

  it("never copies an email that was not verified", () => {
    expect(reasons([person("a", { status: "unverified" })])).toEqual(["no verified email"]);
    const plan = makePlan([person("a", { status: "unverified", more: ["proved@gmail.com"] })], nothing);
    expect(plan.people[0].email).toBe("proved@gmail.com");
  });

  it("does not trust a Google account that was not verified", () => {
    const plan = makePlan([person("a", { google: "111", googleStatus: "unverified" })], nothing);
    expect(plan.google).toEqual([]);
    expect(plan.byEmail).toHaveLength(1);
  });

  it("signs in with the address of the Google account, not with another one", () => {
    const user = person("a", { email: "work@example.com", google: "111", googleEmail: "home@gmail.com", more: ["home@gmail.com"] });
    expect(makePlan([user], nothing).people[0].email).toBe("home@gmail.com");
  });

  it("copies neither of two people with the same verified email", () => {
    const users = [person("a", { email: "same@gmail.com", google: "111" }), person("b", { more: ["Same@gmail.com"] })];
    const plan = makePlan(users, nothing);
    expect(plan.skipped.map((item) => item.id)).toEqual(["user_a"]);
    expect(plan.people.map((item) => [item.id, item.email])).toEqual([["user_b", "b@gmail.com"]]);
    expect(reasons([person("a", { email: "same@gmail.com" }), person("b", { email: "same@gmail.com" })])).toEqual([
      "another Clerk account has the same verified email",
      "another Clerk account has the same verified email",
    ]);
  });

  it("leaves deleted accounts deleted and lists test accounts", () => {
    expect(reasons([person("a", { google: "111" })], { ...nothing, deleted: ["user_a"] })).toEqual(["deleted at TapTrail, stays deleted"]);
    expect(reasons([person("a", { email: "me+clerk_test@example.com" })])).toEqual(["test account, Google does not know its address"]);
  });

  it("does nothing the second time", () => {
    const users = [person("a", { google: "111" }), person("b")];
    const first = makePlan(users, nothing);
    const again = makePlan(users, { people: first.people, google: first.google, deleted: [] });
    expect(again).toEqual({ people: [], google: [], done: ["user_a", "user_b"], byEmail: first.byEmail, skipped: [] });
    const connected = [...first.google, { userId: "user_b", accountId: "222" }];
    expect(makePlan(users, { people: first.people, google: connected, deleted: [] }).byEmail).toEqual([]);
  });

  it("adds a Google account that was connected after the first run", () => {
    const existing = { ...nothing, people: [{ id: "user_a", email: "a@gmail.com" }] };
    const plan = makePlan([person("a", { google: "111" })], existing);
    expect(plan.people).toEqual([]);
    expect(plan.google).toEqual([{ userId: "user_a", accountId: "111" }]);
  });

  it("takes nothing away from somebody who already signed in", () => {
    expect(reasons([person("a")], { ...nothing, people: [{ id: "new", email: "A@gmail.com" }] })).toEqual([
      "this email already belongs to another account in Better Auth",
    ]);
    expect(reasons([person("a", { google: "111" })], { ...nothing, google: [{ accountId: "111", userId: "new" }] })).toEqual([
      "this Google account already belongs to another account",
    ]);
  });

  it("shows little of an address and names a database without its password", () => {
    expect(mask("ann.lee@gmail.com")).toBe("a***@gmail.com");
    expect(mask(null)).toBe("no email");
    expect(hostOf("postgresql://user:secret@ep-one-two-3-pooler.region.aws.neon.tech/db")).toBe("ep-one-two-3");
  });
});

describe("the migration for Better Auth", () => {
  const sql = readFileSync("prisma/migrations/20261231090000_better_auth/migration.sql", "utf8");

  it("only adds tables of its own", () => {
    const touched = [...sql.matchAll(/^(?:ALTER|CREATE) TABLE "(\w+)"/gm)].map((match) => match[1]);
    expect(new Set(touched).size).toBe(12);
    expect(touched.filter((name) => !/^(?:Auth|Oauth)[A-Z]/.test(name))).toEqual([]);
    expect(sql).not.toMatch(/\b(?:DROP|RENAME|TRUNCATE|UPDATE "|DELETE FROM|INSERT)\b/);
  });
});
