"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, type Admin } from "@/lib/admin/access";
import { logAction } from "@/lib/admin/log";
import { findPeople, isUserId } from "@/lib/admin/people";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { blockCache, clearCache } from "@/lib/links/cache";
import { cleanDomain } from "@/lib/links/host";
import { isLinkId } from "@/lib/links/queries";
import { allowed } from "@/lib/security/rate-limit";

export type Reply = { ok: boolean; message: string; at?: number };

const no = (message: string): Reply => ({ ok: false, message });

/** Every action goes through here: first the admin check, then the limit. */
async function asAdmin(run: (admin: Admin) => Promise<Reply>): Promise<Reply> {
  const admin = await requireAdmin();
  try {
    // With Redis down, stopping a harmful link matters more than counting clicks on buttons.
    if (!(await allowed("admin", admin.id).catch(() => true))) {
      return no("That was a lot of changes at once. Wait a minute, then try again.");
    }
    const reply = await run(admin);
    revalidatePath("/admin", "layout");
    revalidatePath("/dashboard", "layout");
    return { ...reply, at: Date.now() };
  } catch (error) {
    await reportError("Admin action", error);
    return { ...no("TapTrail could not save this. Try again in a moment."), at: Date.now() };
  }
}

/** Redis gets a second chance, because an old entry would keep a harmful link alive. */
async function updateCache(codes: string[], blocked: boolean): Promise<boolean> {
  const run = () => (blocked ? blockCache(codes) : clearCache(...codes));
  if (await run()) return true;
  await new Promise((resolve) => setTimeout(resolve, 500));
  return run();
}

const saved = (message: string, cacheUpdated: boolean): Reply => ({
  ok: true,
  message: cacheUpdated
    ? message
    : `${message} The cache did not answer, so the old result may stay for up to ten minutes.`,
});

export async function setLinkBlocked(id: string, blocked: boolean): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof id !== "string" || !isLinkId(id) || typeof blocked !== "boolean") {
      return no("This link no longer exists.");
    }
    const link = await db().$transaction(async (tx) => {
      const found = await tx.link.findUnique({ where: { id }, select: { id: true, code: true } });
      if (!found) return null;
      const { count } = await tx.link.updateMany({
        where: { id, blockedAt: blocked ? null : { not: null } },
        data: { blockedAt: blocked ? new Date() : null },
      });
      if (blocked) {
        await tx.report.updateMany({ where: { linkId: id, closedAt: null }, data: { closedAt: new Date() } });
      }
      if (count > 0) {
        await logAction(tx, admin, blocked ? "link.disable" : "link.restore", { id, name: found.code });
      }
      return found;
    });
    if (!link) return no("This link no longer exists.");
    const cached = await updateCache([link.code], blocked);
    return saved(blocked ? "Link disabled." : "Link restored.", cached);
  });
}

export async function setUserBlocked(id: string, blocked: boolean): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof id !== "string" || !isUserId(id) || typeof blocked !== "boolean") {
      return no("This user no longer exists.");
    }
    const [people, row] = await Promise.all([
      findPeople([id]),
      db().user.findUnique({ where: { id }, select: { id: true } }),
    ]);
    const person = people.get(id);
    if (!person && !row) return no("This user no longer exists.");
    if (blocked && (person?.isAdmin || id === admin.id)) {
      return no("Admins cannot be blocked. Take their address out of ADMIN_EMAILS first.");
    }

    await db().$transaction(async (tx) => {
      // People without links have no row yet.
      await tx.user.createMany({ data: { id }, skipDuplicates: true });
      const { count } = await tx.user.updateMany({
        where: { id, blockedAt: blocked ? null : { not: null } },
        data: { blockedAt: blocked ? new Date() : null },
      });
      if (count > 0) {
        await logAction(tx, admin, blocked ? "user.block" : "user.unblock", {
          id,
          name: person?.email ?? id,
        });
      }
    });
    // Read after the change: a link made in between is found here too.
    const links = await db().link.findMany({ where: { ownerId: id }, select: { code: true } });
    const cached = links.length === 0 || (await updateCache(links.map((link) => link.code), blocked));
    return saved(
      blocked ? "User blocked. Their links no longer work." : "User unblocked. Their links work as before.",
      cached,
    );
  });
}

export async function blockDomain(_: Reply | null, data: FormData): Promise<Reply> {
  return asAdmin(async (admin) => {
    const input = data.get("domain");
    const domain = typeof input === "string" ? cleanDomain(input) : null;
    if (!domain) return no("Enter a domain such as example.com.");

    const added = await db().$transaction(async (tx) => {
      const { count } = await tx.blockedDomain.createMany({ data: { domain }, skipDuplicates: true });
      if (count > 0) await logAction(tx, admin, "domain.block", { id: domain, name: domain });
      return count > 0;
    });
    if (!added) return no(`${domain} is already blocked.`);
    const existing = await db().link.count({
      where: { blockedAt: null, OR: [{ host: domain }, { host: { endsWith: `.${domain}` } }] },
    });
    return {
      ok: true,
      message:
        existing === 0
          ? `${domain} is blocked.`
          : `${domain} is blocked for new links. ${existing} existing ${existing === 1 ? "link leads" : "links lead"} there: use “Find links” to check them.`,
    };
  });
}

export async function unblockDomain(domain: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof domain !== "string") return no("This domain is not blocked.");
    const removed = await db().$transaction(async (tx) => {
      const { count } = await tx.blockedDomain.deleteMany({ where: { domain } });
      if (count > 0) await logAction(tx, admin, "domain.unblock", { id: domain, name: domain });
      return count > 0;
    });
    return removed ? { ok: true, message: `${domain} is allowed again.` } : no("This domain is not blocked.");
  });
}

export async function dismissReports(linkId: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof linkId !== "string" || !isLinkId(linkId)) return no("These reports are gone.");
    const closed = await db().$transaction(async (tx) => {
      const link = await tx.link.findUnique({ where: { id: linkId }, select: { code: true } });
      const { count } = await tx.report.updateMany({
        where: { linkId, closedAt: null },
        data: { closedAt: new Date() },
      });
      if (link && count > 0) await logAction(tx, admin, "report.dismiss", { id: linkId, name: link.code });
      return count;
    });
    return closed > 0 ? { ok: true, message: "Reports dismissed." } : no("Another admin already closed these reports.");
  });
}
