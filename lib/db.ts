import "server-only";
import { PrismaNeon } from "@prisma/adapter-neon";
import { env } from "@/lib/env";
import { PrismaClient } from "@/lib/generated/prisma/client";

const store = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Every query that a page uses must call `await io()` from next/cache first.
 * Next.js also renders pages ahead of a visit, with the user's cookies, when a
 * link to them comes into view. Opening a connection there needs a random number
 * at once, which Next.js forbids, so the page fails. io() makes the read wait for
 * the real visit. Outside of pages it does nothing. tests/page-queries.test.ts
 * checks this.
 */
export function db(): PrismaClient {
  return (store.prisma ??= new PrismaClient({
    // Without limits, a lost connection would hang until the function is stopped,
    // and the click it was saving would be gone without an error or another try.
    adapter: new PrismaNeon({
      connectionString: env().DATABASE_URL,
      connectionTimeoutMillis: 15_000,
      query_timeout: 15_000,
      // In a rush, requests wait for a free connection. Twice the default halves that line;
      // the address is Neon's pooler, which shares its few real connections among thousands.
      max: 20,
    }),
    // The default gives up after two seconds. That turned away half of 100 people who signed up at once.
    transactionOptions: { maxWait: 15_000 },
  }));
}
