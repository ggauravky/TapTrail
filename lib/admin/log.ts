import "server-only";
import type { Admin } from "@/lib/admin/access";
import type { Prisma } from "@/lib/generated/prisma/client";

export const actionNames = {
  "link.disable": "Disabled link",
  "link.restore": "Enabled link",
  "link.delete": "Deleted link",
  "link.undelete": "Restored deleted link",
  "image.erase": "Erased image of link",
  "page.disable": "Disabled bio page",
  "page.restore": "Enabled bio page",
  "page.dismiss": "Dismissed reports for bio page",
  "photo.erase": "Erased photo of bio page",
  "user.block": "Blocked user",
  "user.unblock": "Unblocked user",
  "user.signout": "Signed out everywhere",
  "user.access": "Turned off keys, apps and passkeys of",
  "team.block": "Blocked team",
  "team.unblock": "Unblocked team",
  "team.owner": "Gave a team a new owner:",
  "token.revoke": "Revoked API key",
  "pause.on": "Paused",
  "pause.off": "Reopened",
  "domain.block": "Blocked domain",
  "domain.unblock": "Unblocked domain",
  "report.dismiss": "Dismissed reports for link",
} as const;

export type ActionName = keyof typeof actionNames;

/** Takes the transaction of the change, so there is never one without the other. */
export async function logAction(
  tx: Prisma.TransactionClient,
  admin: Admin,
  action: ActionName,
  target: { id: string; name: string },
  reason?: string,
): Promise<void> {
  await tx.adminAction.create({
    data: {
      adminId: admin.id,
      adminEmail: admin.email,
      action,
      targetId: target.id.slice(0, 255),
      target: target.name.slice(0, 320),
      reason: reason?.slice(0, 500),
    },
  });
}
