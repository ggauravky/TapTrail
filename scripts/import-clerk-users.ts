/**
 * Copies the people who sign in with Clerk to Better Auth, each with the same ID.
 * Everything a person owns points to that ID, so nothing else has to change.
 *
 *   node scripts/import-clerk-users.ts --database MIGRATION_TEST_DATABASE_URL
 *   node scripts/import-clerk-users.ts --database MIGRATION_TEST_DATABASE_URL --apply --confirm <host>
 *
 * The first line changes nothing and prints the host that the second one asks for.
 * It also works before the new tables exist, and then only shows the plan.
 * Safe to run twice: people who are already there are left as they are. It reads
 * from Clerk and never changes anything there.
 */
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { Pool, type PoolClient } from "@neondatabase/serverless";
import { config } from "dotenv";
import { z } from "zod";

const verification = z.object({ status: z.string() }).nullish();

/** The parts of Clerk's answer that matter here. */
export const clerkUser = z.object({
  id: z.string().regex(/^user_[A-Za-z0-9]+$/),
  first_name: z.string().nullish(),
  last_name: z.string().nullish(),
  created_at: z.number(),
  primary_email_address_id: z.string().nullish(),
  email_addresses: z.array(z.object({ id: z.string(), email_address: z.string(), verification })),
  external_accounts: z.array(
    z.object({
      provider: z.string(),
      provider_user_id: z.string().nullish(),
      email_address: z.string().nullish(),
      avatar_url: z.string().nullish(),
      verification,
    }),
  ),
});
export type ClerkUser = z.infer<typeof clerkUser>;

/** What the database already has. */
export type Existing = {
  people: { id: string; email: string }[];
  google: { accountId: string; userId: string }[];
  /** Accounts that were deleted. They stay deleted. */
  deleted: string[];
};

export type Person = { id: string; name: string; email: string; image: string | null; createdAt: Date };
export type Skipped = { id: string; email: string | null; reason: string };

export type Plan = {
  people: Person[];
  /** Google accounts to connect, by their lasting ID at Google. */
  google: { userId: string; accountId: string }[];
  /** Already there, with nothing left to do. */
  done: string[];
  /** Known only by a verified email, now or since an earlier run. The first sign-in with that address at Google connects them. */
  byEmail: { id: string; email: string }[];
  /** Not copied. A person has to look at each of them. */
  skipped: Skipped[];
};

const verified = (item: { verification?: { status: string } | null }) => item.verification?.status === "verified";
const clean = (email: string) => email.trim().toLowerCase();

/** The one address to sign in with, and the Google account when there is one. */
function identity(user: ClerkUser) {
  const emails = user.email_addresses
    .filter(verified)
    .sort((a, b) => Number(b.id === user.primary_email_address_id) - Number(a.id === user.primary_email_address_id))
    .map((item) => clean(item.email_address));
  // Google's address counts only when Clerk lists it as verified too.
  const google = user.external_accounts
    .filter((item) => item.provider === "oauth_google" && verified(item) && /^\d+$/.test(item.provider_user_id ?? ""))
    .map((item) => ({ accountId: item.provider_user_id!, email: clean(item.email_address ?? ""), image: item.avatar_url }))
    .sort((a, b) => emails.indexOf(a.email) - emails.indexOf(b.email));
  const account = google.find((item) => emails.includes(item.email));
  return { emails, google, email: account?.email ?? emails[0] ?? null, image: account?.image ?? null };
}

const isTest = (email: string) => /\+clerk_test@/.test(email);

/** Decides everything and changes nothing. */
export function makePlan(users: ClerkUser[], existing: Existing): Plan {
  const plan: Plan = { people: [], google: [], done: [], byEmail: [], skipped: [] };
  const known = new Map(existing.people.map((person) => [person.id, clean(person.email)]));
  const emailOwner = new Map(existing.people.map((person) => [clean(person.email), person.id]));
  const connected = new Set(existing.google.map((item) => item.userId));
  const googleOwner = new Map(existing.google.map((item) => [item.accountId, item.userId]));
  const deleted = new Set(existing.deleted);

  const all = users.map((user) => ({ user, ...identity(user) }));
  // Counts every verified address of everyone, so nobody gets an address that somebody else has proved too.
  const holders = new Map<string, Set<string>>();
  for (const { user, emails } of all) {
    for (const email of emails) holders.set(email, (holders.get(email) ?? new Set()).add(user.id));
  }

  for (const { user, email, google, image } of all) {
    const { id } = user;
    const skip = (reason: string) => plan.skipped.push({ id, email, reason });

    if (deleted.has(id)) {
      skip("deleted at TapTrail, stays deleted");
      continue;
    }
    if (!email) {
      skip("no verified email");
      continue;
    }
    if (isTest(email)) {
      skip("test account, Google does not know its address");
      continue;
    }
    if (!known.has(id)) {
      if (holders.get(email)!.size > 1) {
        skip("another Clerk account has the same verified email");
        continue;
      }
      if (emailOwner.has(email)) {
        skip("this email already belongs to another account in Better Auth");
        continue;
      }
    }
    if (google.some((item) => (googleOwner.get(item.accountId) ?? id) !== id)) {
      skip("this Google account already belongs to another account");
      continue;
    }

    const missing = google.filter((item) => !googleOwner.has(item.accountId));
    for (const { accountId } of missing) {
      plan.google.push({ userId: id, accountId });
      googleOwner.set(accountId, id);
    }
    if (known.has(id)) {
      if (missing.length === 0) plan.done.push(id);
      if (google.length === 0 && !connected.has(id)) plan.byEmail.push({ id, email: known.get(id)! });
      continue;
    }
    const name = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
    plan.people.push({ id, name, email, image, createdAt: new Date(user.created_at) });
    emailOwner.set(email, id);
    if (google.length === 0) plan.byEmail.push({ id, email });
  }
  return plan;
}

/** Enough to recognise an address you know, and not more. */
export const mask = (email: string | null) => (email ? email.replace(/^(.)[^@]*/, "$1***") : "no email");

/** The first part of the host names the database at Neon, with or without its pool. */
export const hostOf = (url: string) => new URL(url).hostname.split(".")[0].replace(/-pooler$/, "");

const NEW_TABLES = ["AuthUser", "AuthAccount"];
type Print = { rows: number; print: string };

/** The number of rows of every table and a fingerprint of all they hold, except the two this script fills. */
async function fingerprints(client: PoolClient): Promise<Map<string, Print>> {
  const { rows } = await client.query<{ name: string }>(
    `SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`,
  );
  const found = new Map<string, Print>();
  for (const { name } of rows.filter((row) => !NEW_TABLES.includes(row.name))) {
    const table = `"${name.replaceAll('"', '""')}"`;
    const { rows: [row] } = await client.query<Print>(
      `SELECT count(*)::int AS rows, coalesce(md5(string_agg(h, '' ORDER BY h)), '') AS print
       FROM (SELECT md5(t::text) AS h FROM ${table} t) AS x`,
    );
    found.set(name, row);
  }
  return found;
}

async function hasTables(client: PoolClient): Promise<boolean> {
  const { rows } = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [NEW_TABLES],
  );
  return rows.length === NEW_TABLES.length;
}

async function readExisting(client: PoolClient, ready: boolean): Promise<Existing & { owners: Map<string, number> }> {
  const people = ready ? (await client.query<Existing["people"][number]>(`SELECT "id", "email" FROM "AuthUser"`)).rows : [];
  const google = ready
    ? (
        await client.query<Existing["google"][number]>(
          `SELECT "accountId", "userId" FROM "AuthAccount" WHERE "providerId" = 'google'`,
        )
      ).rows
    : [];
  const users = await client.query<{ id: string; deleted: boolean; links: number }>(
    `SELECT u."id", u."deletedAt" IS NOT NULL AS deleted, count(l."id")::int AS links
     FROM "User" u LEFT JOIN "Link" l ON l."ownerId" = u."id" GROUP BY u."id"`,
  );
  return {
    people,
    google,
    deleted: users.rows.filter((user) => user.deleted).map((user) => user.id),
    owners: new Map(users.rows.map((user) => [user.id, user.links])),
  };
}

async function save(client: PoolClient, plan: Plan): Promise<void> {
  for (const { id, name, email, image, createdAt } of plan.people) {
    await client.query(
      `INSERT INTO "AuthUser" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, true, $4, $5, now())`,
      [id, name, email, image, createdAt],
    );
  }
  for (const { userId, accountId } of plan.google) {
    await client.query(
      `INSERT INTO "AuthAccount" ("id", "accountId", "providerId", "userId", "updatedAt") VALUES ($1, $2, 'google', $3, now())`,
      [randomUUID(), accountId, userId],
    );
  }
}

/** Every account at Clerk. A half answer must never look like a whole one, so any problem stops the script. */
async function readClerk(key: string): Promise<ClerkUser[]> {
  const ask = async (path: string): Promise<unknown> => {
    const reply = await fetch(`https://api.clerk.com/v1/${path}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!reply.ok) throw new Error(`Clerk answered with status ${reply.status}`);
    return reply.json();
  };
  const PAGE = 500;
  const users = new Map<string, ClerkUser>();
  for (let offset = 0; ; offset += PAGE) {
    const page = z.array(clerkUser).parse(await ask(`users?limit=${PAGE}&offset=${offset}&order_by=%2Bcreated_at`));
    for (const user of page) users.set(user.id, user);
    if (page.length < PAGE) break;
  }
  const { total_count } = z.object({ total_count: z.number() }).parse(await ask("users/count"));
  if (total_count !== users.size) throw new Error(`Clerk has ${total_count} accounts but sent ${users.size}. Run it again.`);
  return [...users.values()];
}

const say = (line = "") => process.stdout.write(`${line}\n`);

async function main(): Promise<void> {
  config({ path: ".env.local", quiet: true });
  const { values } = parseArgs({
    options: { database: { type: "string" }, apply: { type: "boolean", default: false }, confirm: { type: "string" } },
  });
  // No default, so nobody writes to a database by accident.
  if (!values.database) throw new Error("Say which setting has the address: --database MIGRATION_TEST_DATABASE_URL");
  const url = process.env[values.database];
  if (!url) throw new Error(`${values.database} is not set in .env.local`);
  const key = process.env.CLERK_SECRET_KEY;
  if (!key) throw new Error("CLERK_SECRET_KEY is not set in .env.local");
  const host = hostOf(url);
  say(`Database: ${host}`);
  if (values.apply && values.confirm !== host) throw new Error(`To write to this database, add: --confirm ${host}`);

  const users = await readClerk(key);
  const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 15_000 });
  const client = await pool.connect();
  try {
    // One view of the database from start to end. New clicks of visitors do not show up in it as a change.
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
    const ready = await hasTables(client);
    if (values.apply && !ready) throw new Error("The new tables are not there yet. Run the migration first.");
    const existing = await readExisting(client, ready);
    const plan = makePlan(users, existing);
    const before = await fingerprints(client);

    say(`\nAccounts at Clerk: ${users.length}`);
    say(`  to copy                    ${plan.people.length}`);
    say(`  Google accounts to connect ${plan.google.length}`);
    say(`  already done               ${plan.done.length}`);
    say(`  not copied                 ${plan.skipped.length}`);
    if (plan.byEmail.length > 0) {
      say("\nWithout a Google account so far. They must choose this address at Google the first time:");
      for (const { id, email } of plan.byEmail) say(`  ${id}  ${mask(email)}  links: ${existing.owners.get(id) ?? 0}`);
    }
    if (plan.skipped.length > 0) {
      say("\nNot copied:");
      for (const { id, email, reason } of plan.skipped) {
        say(`  ${id}  ${mask(email)}  links: ${existing.owners.get(id) ?? 0}  ${reason}`);
      }
    }
    const atClerk = new Set(users.map((user) => user.id));
    const gone = new Set(existing.deleted);
    const lost = [...existing.owners].filter(([id]) => !atClerk.has(id) && !gone.has(id));
    say(`\nIn our database, not deleted, but unknown to Clerk: ${lost.length}`);
    for (const [id, links] of lost.slice(0, 20)) say(`  ${id}  links: ${links}`);
    if (lost.length > 20) say(`  and ${lost.length - 20} more`);

    if (!ready) {
      await client.query("ROLLBACK");
      say("\nDry run: nothing was saved. The new tables are not there yet, so this only shows the plan.");
      return;
    }

    await save(client, plan);
    const after = await fingerprints(client);
    const now = await readExisting(client, ready);
    say("\nTable                   before   after");
    const line = (name: string, a: number, b: number) => say(`${name.padEnd(22)} ${String(a).padStart(7)} ${String(b).padStart(7)}`);
    line("AuthUser", existing.people.length, now.people.length);
    line("AuthAccount", existing.google.length, now.google.length);
    for (const [name, { rows }] of before) line(name, rows, after.get(name)?.rows ?? 0);
    const changed = [...before].filter(([name, { print }]) => after.get(name)?.print !== print).map(([name]) => name);
    if (changed.length > 0) throw new Error(`Other tables changed, so nothing was saved: ${changed.join(", ")}`);
    say("Every row of every other table is the same as before.");

    await client.query(values.apply ? "COMMIT" : "ROLLBACK");
    say(values.apply ? "\nSaved." : `\nDry run: nothing was saved. To save, add: --apply --confirm ${host}`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    // Only the message: other parts of a database error can hold an address of a person.
    process.stderr.write(`Stopped: ${error instanceof Error ? error.message : "unknown problem"}\n`);
    process.exitCode = 1;
  });
}
