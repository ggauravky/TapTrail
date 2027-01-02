import type * as Sentry from "@sentry/nextjs";
import { scrub, scrubText } from "@/lib/sentry/scrub";

type Options = NonNullable<Parameters<typeof Sentry.init>[0]>;

/**
 * Shared by server and browser. The privacy page promises that Sentry gets no
 * IP addresses, cookies, form contents or email addresses: change both together.
 */
export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  // Without an address, as in tests or a fork, nothing is sent. Neither is anything from
  // `next dev`: half-written code fails there all the time, and its errors are on the screen.
  enabled: process.env.NODE_ENV === "production" && Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  tracesSampleRate: 0.1,
  // Requests to Google, Upstash and other sites carry no trace headers.
  tracePropagationTargets: [/^\/(?!\/)/],
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false,
    frameContextLines: 5,
  } satisfies Sentry.ExhaustiveDataCollection,
  beforeSend(event) {
    // Otherwise Sentry works out a city from the address of the connection.
    event.user = { ip_address: null, geo: {} };
    if (event.message) event.message = scrubText(event.message);
    for (const exception of event.exception?.values ?? []) {
      if (exception.value) exception.value = scrubText(exception.value);
    }
    event.request = scrub(event.request);
    event.extra = scrub(event.extra);
    return event;
  },
  beforeSendSpan: (span) => scrub(span),
  beforeSendLog: (log) => ({ ...log, message: scrubText(String(log.message)), attributes: scrub(log.attributes) }),
  beforeBreadcrumb: (breadcrumb) => scrub(breadcrumb),
} satisfies Options;
