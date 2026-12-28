import { captureException, captureRouterTransitionStart, init } from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry/options";

/** The part of Sentry that browser.ts loads later. Named imports keep it small. */
export function start() {
  init(sentryOptions);
  return { captureException, captureRouterTransitionStart };
}
