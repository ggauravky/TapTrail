import type { Instrumentation } from "next";

/** Errors nobody caught. The route pattern is kept, never the visited address. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("@/lib/errors");
  await reportError(`${context.routeType} ${context.routePath}`, error);
};
