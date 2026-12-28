import * as Sentry from "@sentry/nextjs";
import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";

export type NoAnswer = { ok: false; message: string; at: number };

const UPDATED = "TapTrail was updated while this page was open. Reload the page, then try again.";
const NO_CONNECTION = "TapTrail did not answer. Check your connection, then try again.";
const FAILED = "Something went wrong at TapTrail. Try again in a moment.";

/** Browsers use a TypeError for every request that got no answer. */
const messageFor = (error: unknown) =>
  unstable_isUnrecognizedActionError(error) ? UPDATED : error instanceof TypeError ? NO_CONNECTION : FAILED;

/**
 * Waits for a server action. Without this, an action that never arrives throws
 * in the form and an error page replaces everything, with all that was typed.
 * The error still goes to Sentry, and the form gets a message it can show.
 */
export async function answer<Reply>(action: Promise<Reply>): Promise<Reply | NoAnswer> {
  try {
    return await action;
  } catch (error) {
    // Redirects and "not found" also arrive as errors, and Next.js handles them.
    unstable_rethrow(error);
    Sentry.captureException(error, { level: "warning", tags: { where: "Server action" } });
    return { ok: false, message: messageFor(error), at: Date.now() };
  }
}
