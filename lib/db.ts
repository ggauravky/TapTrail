import "server-only";
import { PrismaNeon } from "@prisma/adapter-neon";
import { env } from "@/lib/env";
import { PrismaClient } from "@/lib/generated/prisma/client";

const store = globalThis as unknown as { prisma?: PrismaClient };

export function db(): PrismaClient {
  return (store.prisma ??= new PrismaClient({
    // Without limits, a lost connection would hang until the function is stopped,
    // and the click it was saving would be gone without an error or another try.
    adapter: new PrismaNeon({
      connectionString: env().DATABASE_URL,
      connectionTimeoutMillis: 15_000,
      query_timeout: 15_000,
    }),
  }));
}
