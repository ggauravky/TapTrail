import type { captureException } from "@sentry/nextjs";

/**
 * Sentry in the browser. It is large, so it loads once the page is ready to use.
 * Errors before that are kept, and the first one makes it load at once. Client
 * code must import this file and never "@sentry/nextjs", which would put Sentry
 * back into the first scripts of every page.
 */
type Sdk = ReturnType<typeof import("@/lib/sentry/start").start>;
type Caught = Parameters<typeof captureException>;

const KEEP = 20;
let waiting: Caught[] = [];
let sdk: Sdk | undefined;
let loading: Promise<void> | undefined;

const onError = (event: ErrorEvent) => captureError(event.error ?? new Error(event.message));
const onRejection = (event: PromiseRejectionEvent) => captureError(event.reason);

export function loadSentry(): Promise<void> {
  return (loading ??= import("@/lib/sentry/start").then(
    ({ start }) => {
      // From here on Sentry listens itself.
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      sdk = start();
      for (const caught of waiting) sdk.captureException(...caught);
      waiting = [];
    },
    () => {
      // No connection. What is waiting goes out when it is back.
      loading = undefined;
      window.addEventListener("online", () => void loadSentry(), { once: true });
    },
  ));
}

export function captureError(...caught: Caught): void {
  if (sdk) return void sdk.captureException(...caught);
  if (waiting.length < KEEP) waiting.push(caught);
  void loadSentry();
}

export const routeStarted = (...change: Parameters<Sdk["captureRouterTransitionStart"]>): void =>
  sdk?.captureRouterTransitionStart(...change);

export function watchErrors(): void {
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  // First taps come right after the page loads, and starting Sentry would hold them
  // up on a slow phone. Safari has no requestIdleCallback.
  const soon = () =>
    setTimeout(() => {
      if ("requestIdleCallback" in window) requestIdleCallback(() => void loadSentry(), { timeout: 5000 });
      else void loadSentry();
    }, 4000);
  if (document.readyState === "complete") soon();
  else window.addEventListener("load", soon, { once: true });
}
