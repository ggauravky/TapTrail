import "server-only";
import { z } from "zod";
import type { FormState } from "@/lib/links/actions";
import { BLOCKED_TEAM, BLOCKED_USER, DELETED_USER, OFFLINE, TAKEN, TOO_FAST } from "@/lib/links/create";
import { PAUSED } from "@/lib/security/pauses";
import { DENIED } from "@/lib/teams/space";

/** Every kind of problem, with its status. The OpenAPI file lists the same. */
export const problems = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  name_taken: 409,
  request_running: 409,
  too_large: 413,
  invalid: 422,
  confirm_on_website: 422,
  key_reused: 422,
  too_many_requests: 429,
  server_error: 500,
  unavailable: 503,
} as const;
export type Problem = keyof typeof problems;

/** What a handler sends back. The gate turns it into a Response, and may keep it for a repeat. */
export type Answer = { status: number; body: unknown; headers?: Record<string, string> };

export const ok = (body: unknown, status = 200): Answer => ({ status, body });
export const fail = (code: Problem, message: string, field?: string, headers?: Record<string, string>): Answer => ({
  status: problems[code],
  body: { error: { code, message, ...(field && { field }) } },
  headers,
});
export const NOT_FOUND = "This does not exist, or this key cannot reach it.";

/** Names of the website's forms, as the API calls them. */
const fields = { destination: "destination", alias: "name", tags: "tags", expiresAt: "expires_at", clickLimit: "click_limit", password: "password", campaign: "campaign_id" } as const;
const unavailable = new Set<string>([OFFLINE, PAUSED.newLinks]);
const forbidden = new Set<string>([BLOCKED_TEAM, BLOCKED_USER, DELETED_USER, DENIED]);

/** A refusal of the shared steps, which also serve the website, in the words of the API. */
export function fromRefusal(refused: FormState, limited = false): Answer {
  if (refused.confirmHost) {
    return fail("confirm_on_website", `${refused.confirmHost} looks like a copy of a well-known site. If you are sure, make this link on the website, where you can confirm it.`, "destination");
  }
  for (const [name, message] of Object.entries(refused.errors ?? {})) {
    if (message) return fail(message === TAKEN ? "name_taken" : "invalid", message, fields[name as keyof typeof fields]);
  }
  const message = refused.message ?? OFFLINE;
  if (limited || message === TOO_FAST) return fail("too_many_requests", message, undefined, { "Retry-After": message === TOO_FAST ? "60" : "3600" });
  return fail(unavailable.has(message) ? "unavailable" : forbidden.has(message) ? "forbidden" : "invalid", message);
}

/** The first thing that is wrong with what was sent, and where. */
export function fromIssues({ issues }: z.ZodError): Answer {
  const [issue] = issues;
  if (issue.code === "unrecognized_keys") return fail("invalid", `There is no field "${issue.keys[0]}" here.`, issue.keys[0]);
  return fail("invalid", issue.message, issue.path.length > 0 ? issue.path.join(".") : undefined);
}
