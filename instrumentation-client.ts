import { announceRoute } from "@/lib/route-start";
import { routeStarted, watchErrors } from "@/lib/sentry/browser";

watchErrors();

export const onRouterTransitionStart: typeof routeStarted = (url, ...rest) => {
  routeStarted(url, ...rest);
  announceRoute(url);
};
