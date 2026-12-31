"use server";

import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { currentUserId } from "@/lib/auth";
import { reportError } from "@/lib/errors";
import { identity } from "@/lib/identity";
import { openConnection } from "@/lib/keys/connection";
import { isPaused } from "@/lib/security/pauses";
import { isSafeReturn, readAppRequest } from "@/lib/sign-in/app-request";

export type AnswerState = {
  /** The way back to the app. */
  url?: string;
  allowed?: boolean;
  problem?: "expired" | "full" | "paused" | "other-account" | "failed";
  at?: number;
};

const answers = z.object({ query: z.string().min(1).max(8000), person: z.string().max(100), answer: z.enum(["allow", "cancel"]) });

const failed = (problem: NonNullable<AnswerState["problem"]>): AnswerState => ({ problem, at: Date.now() });

/** The person allows an app, or not. Better Auth checks the request once more and makes the code for the app. */
export async function answerApp(_: AnswerState, data: FormData): Promise<AnswerState> {
  const found = answers.safeParse(Object.fromEntries(data));
  if (!found.success) return failed("failed");
  const { query, person, answer } = found.data;
  const userId = await currentUserId();
  if (!userId) redirect(`/sign-in?${query}`);
  // Signed in with another account in a second tab: the page still shows the first one.
  if (userId !== person) return failed("other-account");
  try {
    const request = await readAppRequest(query);
    if (!request) return failed("expired");
    const accept = answer === "allow";
    if (accept) {
      if (await isPaused("newApps")) return failed("paused");
      const opened = await openConnection(userId, request.clientId, request.name);
      if (opened === "full") return failed("full");
      if (opened === "gone") return failed("failed");
    }
    const { url } = await identity().api.oauth2Consent({ body: { accept, oauth_query: query }, headers: await headers() });
    if (!isSafeReturn(url)) throw new Error("The app wants an address that is not allowed");
    return { url, allowed: accept, at: Date.now() };
  } catch (error) {
    if (isAPIError(error) && error.body?.error === "invalid_signature") return failed("expired");
    await reportError("Allow an app", error);
    return failed("failed");
  }
}
