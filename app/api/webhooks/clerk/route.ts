import { verifyWebhook } from "@clerk/nextjs/webhooks";
import type { NextRequest } from "next/server";
import { stopAccount } from "@/lib/accounts/delete";
import { reportError } from "@/lib/errors";

const answer = (status: number) => new Response(null, { status });

/** Clerk calls this when an account is deleted, and again later unless the answer is 2xx. */
export async function POST(request: NextRequest) {
  const signingSecret = process.env.CLERK_WEBHOOK_SIGNING_SECRET;
  if (!signingSecret) return answer(503);

  let event;
  try {
    // Checks the signature and that the message is not an old one sent again.
    event = await verifyWebhook(request, { signingSecret });
  } catch {
    return answer(400);
  }
  if (event.type !== "user.deleted" || !event.data.id) return answer(204);

  try {
    await stopAccount(event.data.id);
    return answer(204);
  } catch (error) {
    await reportError("Account deletion", error);
    return answer(500);
  }
}
