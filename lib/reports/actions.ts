"use server";

import { headers } from "next/headers";
import { shapeOf } from "@/lib/bio/names";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { reportError } from "@/lib/errors";
import { linkIdByCode } from "@/lib/links/by-code";
import { codeFrom, DETAILS_MAX, isReason, pageNameFrom } from "@/lib/reports/reasons";
import { clientNetwork } from "@/lib/security/network";
import { allowed } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { visitorHash } from "@/lib/security/visitor";

export type ReportState = {
  ok?: boolean;
  message?: string;
  errors?: { link?: string; reason?: string; details?: string };
  at?: number;
};

/** More reports about the same link or page would tell an admin nothing new. */
const OPEN_PER_LINK = 20;

export async function sendReport(_: ReportState, data: FormData): Promise<ReportState> {
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const fail = (state: ReportState): ReportState => ({ ...state, at: Date.now() });

  const name = pageNameFrom(text("link"), env().NEXT_PUBLIC_APP_URL);
  const code = name ? null : codeFrom(text("link"), env().NEXT_PUBLIC_APP_URL);
  const reason = text("reason");
  const details = text("details");
  if ((!code && !name) || !isReason(reason) || details.length > DETAILS_MAX) {
    return fail({
      errors: {
        link: code || name ? undefined : "Enter a TapTrail link or page.",
        reason: isReason(reason) ? undefined : "Choose a reason.",
        details: details.length > DETAILS_MAX ? `Use ${DETAILS_MAX} characters or fewer.` : undefined,
      },
    });
  }

  try {
    // Lives only in Redis, for as long as the limit runs. The report itself holds no trace of it.
    const sender = visitorHash(env().VISITOR_HASH_SECRET, {
      scope: "report",
      day: "",
      ip: clientNetwork(await headers()),
      agent: "",
    });
    const tooMany = "You sent several reports already. Try again later.";
    if (!(await allowed("report", sender))) return fail({ message: tooMany });

    // As with new links, a blocked browser check does not lock people out.
    if (!(await verifyTurnstile(text("cf-turnstile-response"), "report-link"))) {
      if (!(await allowed("uncheckedReport", sender)) || !(await allowed("uncheckedReports", "all"))) {
        return fail({
          message: "TapTrail could not check your browser. Allow challenges.cloudflare.com in your ad blocker, then try again.",
        });
      }
    }

    if (name) {
      const page = await db().bioPage.findFirst({
        where: { names: { some: { shape: shapeOf(name).slice(0, 30) } }, publishedAt: { not: null }, blockedAt: null },
        select: { id: true, _count: { select: { reports: { where: { closedAt: null } } } } },
      });
      if (!page) return fail({ errors: { link: "There is no page with this name. Check it for typos." } });
      if (page._count.reports < OPEN_PER_LINK) await db().pageReport.create({ data: { pageId: page.id, reason, details: details || null } });
      return { ok: true, at: Date.now() };
    }

    const id = code && await linkIdByCode(code);
    const link = id && await db().link.findUnique({
      where: { id },
      select: { id: true, destination: true, _count: { select: { reports: { where: { closedAt: null } } } } },
    });
    if (!link) return fail({ errors: { link: "There is no link with this name. Check it for typos." } });
    if (link._count.reports < OPEN_PER_LINK) {
      await db().report.create({
        data: { linkId: link.id, reason, details: details || null, destination: link.destination },
      });
    }
    return { ok: true, at: Date.now() };
  } catch (error) {
    await reportError("Send report", error);
    return fail({ message: "TapTrail could not send this. Try again in a moment." });
  }
}
