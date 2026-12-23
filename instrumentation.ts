import * as Sentry from "@sentry/nextjs";
import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./sentry.server.config");
}

/** Errors nobody caught. The route pattern is kept, never the visited address. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  // First, so Sentry has the route. It drops the copy that reportError sends.
  Sentry.captureRequestError(error, request, context);
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("@/lib/errors");
  await reportError(`${context.routeType} ${context.routePath}`, error);
};
