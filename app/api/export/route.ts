import { ownCampaign } from "@/lib/campaigns/queries";
import { reportError } from "@/lib/errors";
import { campaignRows, clickRows, dayRows } from "@/lib/export/clicks";
import { parsePeriod } from "@/lib/export/csv";
import { getOwnLink } from "@/lib/links/queries";
import { allowed } from "@/lib/security/rate-limit";
import { spaceFor } from "@/lib/teams/space";

const refuse = (status: number, text: string) =>
  new Response(text, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: Request) {
  const space = await spaceFor("view");
  if (!space) return refuse(401, "Sign in first.");

  const query = new URL(request.url).searchParams;
  const period = parsePeriod(query.get("from"), query.get("to"));
  if (!period) return refuse(400, "Choose a first and last day, in that order.");
  if (!(await allowed("export", space.userId).catch(() => true))) {
    return refuse(429, "That was a lot of downloads at once. Wait a minute, then try again.");
  }

  const id = query.get("link");
  const link = id === null ? null : await getOwnLink(space.id, id);
  if (id !== null && !link) return refuse(404, "This link no longer exists.");

  const campaignId = query.get("campaign");
  const campaign = campaignId === null ? null : await ownCampaign(space.id, campaignId);
  if (campaignId !== null && !campaign) return refuse(404, "This campaign no longer exists.");

  const wanted = query.get("rows");
  const perDay = wanted === "days";
  const which = link ? link.id : campaign ? { campaign: campaign.id } : null;
  const rows = wanted === "campaigns" ? campaignRows(space.id, period) : (perDay ? dayRows : clickRows)(space.id, which, period);
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await rows.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(value));
      } catch (error) {
        await reportError("Export", error);
        // Breaks the download off, so half a file is never mistaken for a whole one.
        controller.error(new Error("Export failed"));
      }
    },
    cancel: () => void rows.return(undefined),
  });
  const name = `taptrail-${perDay ? "days-" : ""}${link?.code ?? (wanted === "campaigns" ? "campaigns" : campaign ? "campaign" : "all-links")}-${query.get("from")}-to-${query.get("to")}.csv`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
