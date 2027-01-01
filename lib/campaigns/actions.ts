"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { reportError } from "@/lib/errors";
import { Prisma } from "@/lib/generated/prisma/client";
import { ownCampaign } from "@/lib/campaigns/queries";
import { checkAccount, OFFLINE, text, TOO_FAST, touchUser } from "@/lib/links/create";
import { cleanSearch, everything } from "@/lib/links/list";
import { findOwnLinks, isLinkId } from "@/lib/links/queries";
import { allowed } from "@/lib/security/rate-limit";
import { actingSpace, Denied, hold } from "@/lib/teams/space";

export type CampaignState = { ok?: boolean; id?: string; message?: string; errors?: { name?: string; note?: string }; at?: number };
const now = (state: CampaignState): CampaignState => ({ ...state, at: Date.now() });

const CAMPAIGNS_MAX = 200;
const GONE = "This campaign no longer exists.";
const line = (max: number) =>
  z.string().transform((typed) => typed.normalize("NFC").replace(/[\p{C}\s]+/gu, " ").trim()).pipe(z.string().max(max));

/** Makes a campaign, or changes the name and note of the one in `id`. */
export async function saveCampaign(id: string | null, _: CampaignState, data: FormData): Promise<CampaignState> {
  const space = await actingSpace("edit", data.get("space"));
  if ("refused" in space) return now({ message: space.refused });
  const name = line(60).safeParse(text(data, "name"));
  const note = line(300).safeParse(text(data, "note"));
  const errors = {
    name: !name.success ? "Use 60 characters or fewer." : name.data ? undefined : "Give the campaign a name.",
    note: note.success ? undefined : "Use 300 characters or fewer.",
  };
  if (!name.success || !note.success || errors.name) return now({ errors });
  const fields = { name: name.data, note: note.data || null };
  const requestKey = isLinkId(text(data, "requestKey")) ? text(data, "requestKey") : null;

  let made: string;
  try {
    if (!(await allowed("change", space.userId))) return now({ message: TOO_FAST });
    if (id !== null) {
      if (!isLinkId(String(id))) return now({ message: GONE });
      const changed = await db().$transaction(async (tx) => {
        await hold(tx, space);
        return tx.campaign.updateMany({ where: { id, ownerId: space.id, removedAt: null }, data: fields });
      });
      if (changed.count === 0) return now({ message: GONE });
      revalidatePath("/dashboard", "layout");
      return now({ ok: true, id, message: "Changes saved." });
    }
    const refused = await checkAccount(space);
    if (refused) return now({ message: refused.message });
    await touchUser(space.id);
    const reply = await db().$transaction(async (tx) => {
      await hold(tx, space);
      const known = requestKey && (await tx.campaign.findUnique({ where: { ownerId_requestKey: { ownerId: space.id, requestKey } }, select: { id: true } }));
      if (known) return known.id;
      if ((await tx.campaign.count({ where: { ownerId: space.id, removedAt: null } })) >= CAMPAIGNS_MAX) return null;
      return (await tx.campaign.create({ data: { ...fields, ownerId: space.id, requestKey }, select: { id: true } })).id;
    });
    if (!reply) return now({ message: `You can have ${CAMPAIGNS_MAX} campaigns. Remove one you no longer need.` });
    made = reply;
  } catch (error) {
    if (error instanceof Denied) return now({ message: error.message });
    // The same form, sent twice at the same moment.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && requestKey) {
      const twin = await db().campaign.findUnique({ where: { ownerId_requestKey: { ownerId: space.id, requestKey } }, select: { id: true } });
      if (twin) return now({ ok: true, id: twin.id });
    }
    await reportError("Save campaign", error);
    return now({ message: OFFLINE });
  }
  revalidatePath("/dashboard", "layout");
  return now({ ok: true, id: made });
}

/** Takes the campaign away. Its links, codes and clicks stay as they are. */
export async function removeCampaign(id: string): Promise<CampaignState> {
  const space = await actingSpace();
  if ("refused" in space) return now({ message: space.refused });
  try {
    if (!(await allowed("change", space.userId))) return now({ message: TOO_FAST });
    if (isLinkId(String(id))) {
      await db().$transaction(async (tx) => {
        await hold(tx, space);
        // One that is already gone was removed in another tab, which is what they wanted.
        await tx.campaign.updateMany({ where: { id, ownerId: space.id, removedAt: null }, data: { removedAt: new Date() } });
      });
    }
  } catch (error) {
    if (error instanceof Denied) return now({ message: error.message });
    await reportError("Remove campaign", error);
    return now({ message: OFFLINE });
  }
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/campaigns");
}

export type FoundLink = { id: string; code: string; destination: string; here: boolean; campaign: string | null };

/** Links to add to a campaign: the newest ones, or those that match the search. */
export async function findLinks(campaignId: string, typed: string): Promise<{ links?: FoundLink[]; message?: string }> {
  const space = await actingSpace("view");
  if ("refused" in space) return { message: space.refused };
  try {
    if (!(await allowed("draft", space.userId))) return { message: TOO_FAST };
    if (!(await ownCampaign(space.id, String(campaignId)))) return { message: GONE };
    const links = await findOwnLinks(space.id, { ...everything, q: cleanSearch(String(typed)) }, 20);
    return {
      links: links.map(({ id, code, image, destination, campaign }) => ({
        id,
        code,
        destination: image ? (image.title ?? "Image") : destination.replace(/^https?:\/\//, ""),
        here: campaign?.id === campaignId,
        campaign: campaign && campaign.id !== campaignId ? campaign.name : null,
      })),
    };
  } catch (error) {
    await reportError("Find links", error);
    return { message: "The links could not be loaded. Try again." };
  }
}
