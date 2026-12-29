const EVENT = "taptrail:route";

/** Called by instrumentation-client.ts when the router starts to change the page. */
export const announceRoute = (url: string): void => void window.dispatchEvent(new CustomEvent(EVENT, { detail: url }));

export function onRouteStart(listener: (url: string) => void): () => void {
  const heard = (event: Event) => {
    if (event instanceof CustomEvent && typeof event.detail === "string") listener(event.detail);
  };
  window.addEventListener(EVENT, heard);
  return () => window.removeEventListener(EVENT, heard);
}
