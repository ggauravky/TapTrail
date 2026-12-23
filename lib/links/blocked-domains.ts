import "server-only";
import { db } from "@/lib/db";
import { domainsAbove, hostOf } from "@/lib/links/host";

export async function isBlockedDestination(url: string): Promise<boolean> {
  const found = await db().blockedDomain.findFirst({
    where: { domain: { in: domainsAbove(hostOf(url)) } },
    select: { domain: true },
  });
  return found !== null;
}
