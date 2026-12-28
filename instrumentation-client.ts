import { routeStarted, watchErrors } from "@/lib/sentry/browser";

watchErrors();

export const onRouterTransitionStart = routeStarted;
