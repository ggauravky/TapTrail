"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, type Admin } from "@/lib/admin/access";
import { logAction } from "@/lib/admin/log";
import { findOwners, findPeople, isTeamId, isUserId } from "@/lib/admin/people";
import { refreshPages } from "@/lib/bio/cache";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { destroyImage } from "@/lib/images/cloudinary";
import { isBlockedDestination } from "@/lib/links/blocked-domains";
import { closeAll } from "@/lib/keys/connection";
import { updateCache } from "@/lib/links/cache";
import { markDeleted, unmarkDeleted } from "@/lib/links/delete";
import { cleanDomain } from "@/lib/links/host";
import { isLinkId } from "@/lib/links/queries";
import { linkState } from "@/lib/links/state";
import { isPauseName, pauses } from "@/lib/security/pauses";
import { allowed } from "@/lib/security/rate-limit";
import { about, lockTeam, logTeam, memberOf } from "@/lib/teams/change";

export type Reply = { ok: boolean; message: string; at?: number };

const REASON_MAX = 300;
const stillClosed = {
  blocked: "It stays closed, because the link or its owner is blocked.",
  off: "It stays closed, because its owner turned it off or deleted their account.",
  expired: "It stays closed, because it has expired.",
  full: "It stays closed, because it reached its click limit.",
};

const REASON_NEEDED = `Write a reason, up to ${REASON_MAX} characters.`;

const readReason = (reason: unknown): string | null => {
  const why = typeof reason === "string" ? reason.trim() : "";
  return why.length < 3 || why.length > REASON_MAX ? null : why;
};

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
    return saved(blocked ? "Link disabled." : "Link enabled.", cached);
  });
}

export async function deleteLink(id: string, reason: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof id !== "string" || !isLinkId(id)) return no("This link no longer exists.");
    const why = readReason(reason);
    if (!why) return no(REASON_NEEDED);
    const code = await db().$transaction(async (tx) => {
      const [deleted] = await markDeleted(tx, [id], admin.id, null);
      if (!deleted) return null;
      await tx.report.updateMany({ where: { linkId: id, closedAt: null }, data: { closedAt: new Date() } });
      await logAction(tx, admin, "link.delete", { id, name: deleted }, why);
      return deleted;
    });
    if (!code) return no("This link was deleted already.");
    return saved("Link deleted.", await updateCache([code], true));
  });
}

/**
 * The one exception to keeping everything: an illegal or harmful picture is
 * erased for good, and its link is deleted. The log keeps who did it and why.
 */
export async function eraseImage(id: string, reason: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof id !== "string" || !isLinkId(id)) return no("This link no longer exists.");
    const why = readReason(reason);
    if (!why) return no(REASON_NEEDED);
    const link = await db().link.findUnique({
      where: { id },
      select: { code: true, image: { select: { publicId: true, erasedAt: true } } },
    });
    if (!link?.image) return no("This link has no image.");
    if (link.image.erasedAt) return no("This image was erased already.");
    try {
      await destroyImage(link.image.publicId);
    } catch (error) {
      await reportError("Erase image", error);
      return no("Cloudinary did not answer, so the image is still there. Disable the link now, then try again.");
    }
    await db().$transaction(async (tx) => {
      await markDeleted(tx, [id], admin.id, null);
      await tx.linkImage.update({ where: { linkId: id }, data: { erasedAt: new Date() } });
      await tx.report.updateMany({ where: { linkId: id, closedAt: null }, data: { closedAt: new Date() } });
      await logAction(tx, admin, "image.erase", { id, name: link.code }, why);
    });
    return saved("Image erased for good.", await updateCache([link.code], true));
  });
}

/** Undoes only the deletion. Everything else that closes the link stays as it is. */
export async function undeleteLink(id: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof id !== "string" || !isLinkId(id)) return no("This link no longer exists.");
    const link = await db().link.findFirst({
      where: { id, deletedAt: { not: null } },
      select: {
        code: true,
        ownerId: true,
        destination: true,
        deletedAt: true,
        deletedBy: true,
        image: { select: { erasedAt: true } },
      },
    });
    if (!link) return no("This link is not deleted.");
    if (link.image?.erasedAt) return no("The image of this link was erased for good, so there is nothing to restore.");
    if (await isBlockedDestination(link.destination)) {
      return no("This link leads to a blocked domain. Unblock the domain first.");
    }
    const restored = await db().$transaction(async (tx) => {
      if (!(await unmarkDeleted(tx, id))) return false;
      const by = link.deletedBy === link.ownerId ? "its owner" : "an admin";
      // The link forgets this when it comes back, so the log keeps it.
      await logAction(tx, admin, "link.undelete", { id, name: link.code }, `Was deleted by ${by} on ${link.deletedAt?.toISOString().slice(0, 16).replace("T", " ")} UTC`);
      return true;
    });
    if (!restored) return no("This link is not deleted.");
    const now = await db().link.findUniqueOrThrow({ where: { id }, include: { owner: true } });
    const cached = await updateCache([link.code], false);
    const state = linkState(now, new Date());
    return saved(state === "on" ? "Link restored. It works again." : `Link restored. ${stillClosed[state]}`, cached);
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
    const [linksDone, pageDone] = await Promise.all([
      updateCache(links.map((link) => link.code), blocked),
      refreshPages({ ownerId: id }, blocked),
    ]);
    const cached = linksDone && pageDone;
    return saved(
      blocked ? "User blocked. Their links no longer work." : "User unblocked. Their links work as before.",
      cached,
    );
  });
}

/** Stops the links and keys of a team. Its members keep their own links. */
export async function setTeamBlocked(id: string, blocked: boolean): Promise<Reply> {
  return asAdmin(async (admin) => {
    const team = typeof id === "string" && isTeamId(id) && typeof blocked === "boolean" ? await db().team.findUnique({ where: { id }, select: { name: true, closedAt: true } }) : null;
    if (!team) return no("This team no longer exists.");
    await db().$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({ where: { id, blockedAt: blocked ? null : { not: null } }, data: { blockedAt: blocked ? new Date() : null } });
      if (count > 0) await logAction(tx, admin, blocked ? "team.block" : "team.unblock", { id, name: team.name });
    });
    const links = await db().link.findMany({ where: { ownerId: id }, select: { code: true } });
    const cached = await updateCache(links.map((link) => link.code), blocked || team.closedAt !== null);
    return saved(blocked ? "Team blocked. Its links and keys no longer work." : team.closedAt ? "Team unblocked. It stays closed." : "Team unblocked. Its links work as before.", cached);
  });
}

/** For a team whose owners are blocked or gone. Everyone else stays as they are. */
export async function makeTeamOwner(id: string, userId: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof id !== "string" || !isTeamId(id) || typeof userId !== "string" || !isUserId(userId)) return no("This person is not in the team.");
    const email = (await findPeople([userId])).get(userId)?.email;
    return db().$transaction(async (tx) => {
      const team = await lockTeam(tx, id);
      const member = team && (await memberOf(tx, id, userId));
      if (!member || !email) return no("This person is not in the team.");
      if (member.role !== "OWNER") {
        await tx.teamMember.update({ where: { teamId_userId: { teamId: id, userId } }, data: { role: "OWNER" } });
        await logTeam(tx, id, admin.id, "role", about(userId, "made an owner by TapTrail"));
        await logAction(tx, admin, "team.owner", { id, name: `${team.name}, ${email}` });
      }
      return { ok: true, message: "They are an owner now." };
    });
  });
}

export async function revokeApiToken(id: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    const token = typeof id === "string" && isLinkId(id) ? await db().apiToken.findUnique({ where: { id }, select: { ending: true, ownerId: true } }) : null;
    if (!token) return no("This key no longer exists.");
    const owner = (await findOwners([token.ownerId])).get(token.ownerId) ?? "Deleted account";
    await db().$transaction(async (tx) => {
      const { count } = await tx.apiToken.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
      if (count > 0) await logAction(tx, admin, "token.revoke", { id, name: `${token.ending}, ${owner}` });
    });
    return { ok: true, message: "Key revoked. It no longer works." };
  });
}

/** Ends all sessions. Whoever else was signed in could have added a passkey, which closeUserAccess removes. */
export async function signOutUser(id: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    const person = typeof id === "string" && isUserId(id) ? (await findPeople([id])).get(id) : undefined;
    if (!person) return no("This user no longer exists.");
    const count = await db().$transaction(async (tx) => {
      const ended = await tx.authSession.deleteMany({ where: { userId: id } });
      if (ended.count > 0) await logAction(tx, admin, "user.signout", { id, name: person.email });
      return ended.count;
    });
    return { ok: true, message: count > 0 ? "Signed out on every device." : "They were not signed in anywhere." };
  });
}

export async function closeUserAccess(id: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    const person = typeof id === "string" && isUserId(id) ? (await findPeople([id])).get(id) : undefined;
    if (!person) return no("This user no longer exists.");
    const count = await db().$transaction(async (tx) => {
      const closed = await closeAll(tx, id);
      if (closed > 0) await logAction(tx, admin, "user.access", { id, name: person.email });
      return closed;
    });
    return { ok: true, message: count > 0 ? "Keys and apps turned off, passkeys removed. New ones can be made." : "There were no active keys, apps or passkeys." };
  });
}

export async function setPaused(name: string, paused: boolean): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (!isPauseName(name) || typeof paused !== "boolean") return no("This switch does not exist.");
    const since = paused ? new Date() : null;
    await db().$transaction(async (tx) => {
      await tx.pause.createMany({ data: { name }, skipDuplicates: true });
      const { count } = await tx.pause.updateMany({ where: { name, since: paused ? null : { not: null } }, data: { since } });
      if (count > 0) await logAction(tx, admin, paused ? "pause.on" : "pause.off", { id: name, name: pauses[name].name.toLowerCase() });
    });
    return { ok: true, message: `${pauses[name].name}: ${paused ? "paused" : "open again"}.` };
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
      where: { blockedAt: null, deletedAt: null, OR: [{ host: domain }, { host: { endsWith: `.${domain}` } }] },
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

/** A disabled page is gone for everyone. Its links go on working by themselves. */
export async function setPageBlocked(id: string, blocked: boolean): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof id !== "string" || !isLinkId(id) || typeof blocked !== "boolean") return no("This page does not exist.");
    const page = await db().$transaction(async (tx) => {
      const found = await tx.bioPage.findUnique({ where: { id }, select: { name: true } });
      if (!found) return null;
      const { count } = await tx.bioPage.updateMany({
        where: { id, blockedAt: blocked ? null : { not: null } },
        data: { blockedAt: blocked ? new Date() : null },
      });
      if (blocked) await tx.pageReport.updateMany({ where: { pageId: id, closedAt: null }, data: { closedAt: new Date() } });
      if (count > 0) await logAction(tx, admin, blocked ? "page.disable" : "page.restore", { id, name: `@${found.name}` });
      return found;
    });
    if (!page) return no("This page does not exist.");
    return saved(blocked ? "Page disabled." : "Page enabled. It is online again if its owner published it.", await refreshPages({ pageId: id }, blocked));
  });
}

/** Like eraseImage: only for illegal or harmful pictures. The page goes on without a photo. */
export async function erasePhoto(id: string, reason: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof id !== "string" || !isLinkId(id)) return no("This photo does not exist.");
    const why = readReason(reason);
    if (!why) return no(REASON_NEEDED);
    const photo = await db().bioPhoto.findUnique({
      where: { id },
      select: { publicId: true, erasedAt: true, pageId: true, page: { select: { name: true } } },
    });
    if (!photo) return no("This photo does not exist.");
    if (photo.erasedAt) return no("This photo was erased already.");
    try {
      await destroyImage(photo.publicId);
    } catch (error) {
      await reportError("Erase bio photo", error);
      return no("Cloudinary did not answer, so the photo is still there. Disable the page now, then try again.");
    }
    await db().$transaction(async (tx) => {
      await tx.bioPhoto.update({ where: { id }, data: { erasedAt: new Date() } });
      await tx.bioPage.updateMany({ where: { photoId: id }, data: { photoId: null } });
      await logAction(tx, admin, "photo.erase", { id, name: `@${photo.page.name}` }, why);
    });
    return saved("Photo erased for good.", await refreshPages({ pageId: photo.pageId }));
  });
}

export async function dismissPageReports(pageId: string): Promise<Reply> {
  return asAdmin(async (admin) => {
    if (typeof pageId !== "string" || !isLinkId(pageId)) return no("These reports are gone.");
    const closed = await db().$transaction(async (tx) => {
      const page = await tx.bioPage.findUnique({ where: { id: pageId }, select: { name: true } });
      const { count } = await tx.pageReport.updateMany({ where: { pageId, closedAt: null }, data: { closedAt: new Date() } });
      if (page && count > 0) await logAction(tx, admin, "page.dismiss", { id: pageId, name: `@${page.name}` });
      return count;
    });
    return closed > 0 ? { ok: true, message: "Reports dismissed." } : no("Another admin already closed these reports.");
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
