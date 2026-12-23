import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";

const HOUR = 3_600_000;

/** Notes that someone used their links, at most once an hour, after the page is sent. */
export function markActive(userId: string): void {
  after(async () => {
    const now = new Date();
    try {
      await db().user.updateMany({
        where: {
          id: userId,
          OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: new Date(now.getTime() - HOUR) } }],
        },
        data: { lastActiveAt: now },
      });
    } catch (error) {
      await reportError("Mark active", error);
    }
  });
}
