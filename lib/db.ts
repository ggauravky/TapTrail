import "server-only";
import { PrismaNeon } from "@prisma/adapter-neon";
import { env } from "@/lib/env";
import { PrismaClient } from "@/lib/generated/prisma/client";

const store = globalThis as unknown as { prisma?: PrismaClient };

export function db(): PrismaClient {
  return (store.prisma ??= new PrismaClient({
    adapter: new PrismaNeon({ connectionString: env().DATABASE_URL }),
  }));
}
