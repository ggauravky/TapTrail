"use server";

import { revalidatePath } from "next/cache";
import { reasonText } from "@/lib/checks/result";
import { pauseChecks, saveCheck } from "@/lib/checks/store";
import { visit } from "@/lib/checks/visit";
import { reportError } from "@/lib/errors";
import type { FormState } from "@/lib/links/actions";
import { BLOCKED_TEAM, BLOCKED_USER, OFFLINE, TOO_FAST } from "@/lib/links/create";
import { hostOf } from "@/lib/links/host";
import { getOwnLink, isLinkId } from "@/lib/links/queries";
import { allowed } from "@/lib/security/rate-limit";
import { actingSpace } from "@/lib/teams/space";

const GONE = "This link no longer exists.";
const now = (reply: FormState): FormState => ({ ...reply, at: Date.now() });

/** Opens the address of one own link right away. The link itself is never changed. */
export async function checkNow(id: string): Promise<FormState> {
  const space = await actingSpace();
  if ("refused" in space) return now({ message: space.refused });
  try {
    if (!(await allowed("check", space.userId))) return now({ message: "That was a lot of checks. Wait ten minutes, then try again." });
    const link = await getOwnLink(space.id, String(id));
    if (!link) return now({ message: GONE });
    if (link.owner.blockedAt) return now({ message: space.team ? BLOCKED_TEAM : BLOCKED_USER });
    if (link.blockedAt || link.image || link.check?.paused) return now({ message: "This link is not checked." });
    // From everyone together, so nobody can use TapTrail to bother a website.
    if (!(await allowed("checkSite", hostOf(link.destination)))) {
      return now({ message: "This site was checked often just now. Try again in ten minutes." });
    }
    const outcome = await visit(link.destination);
    if (!(await saveCheck(link, outcome, new Date()))) return now({ message: "The link was changed meanwhile. Check it again." });
    revalidatePath("/dashboard", "layout");
    const { result, reason, status } = outcome;
    if (result === "ok" || !reason) return now({ ok: true, message: "The page answers." });
    return now({ ok: true, message: `${result === "failed" ? "The check failed." : "No clear answer."} ${reasonText(reason, status)}` });
  } catch (error) {
    await reportError("Check link now", error);
    return now({ message: OFFLINE });
  }
}

/** Switches the check of one link on or off. */
export async function setChecks(id: string, on: boolean): Promise<FormState> {
  const space = await actingSpace();
  if ("refused" in space) return now({ message: space.refused });
  try {
    if (!(await allowed("change", space.userId))) return now({ message: TOO_FAST });
    if (!isLinkId(String(id)) || !(await pauseChecks(space.id, String(id), on !== true))) return now({ message: GONE });
    revalidatePath("/dashboard", "layout");
    return now({ ok: true, message: on === true ? "This link is checked again." : "This link is not checked any more." });
  } catch (error) {
    await reportError("Switch link check", error);
    return now({ message: OFFLINE });
  }
}
