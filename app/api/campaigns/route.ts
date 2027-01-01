import { campaignChoices } from "@/lib/campaigns/queries";
import { spaceFor } from "@/lib/teams/space";

/** The names of all campaigns, for the forms where one is chosen. */
export async function GET() {
  const space = await spaceFor("view");
  if (!space) return new Response("Sign in first", { status: 401 });
  return Response.json({ campaigns: await campaignChoices(space.id) }, { headers: { "Cache-Control": "private, no-store" } });
}
