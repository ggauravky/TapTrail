import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { db } from "@/lib/db";

/** Emergency switches for the admin panel. Short links and people who are signed in go on in every case. */
export const pauses = {
  signUps: { name: "New accounts", text: "Nobody can make a new account. Everyone who has one can still sign in." },
  newLinks: { name: "New links", text: "Nobody can make links, on the website or through an assistant. All existing links go on working." },
  bioPages: { name: "Bio page changes", text: "Nobody can make or change a bio page. Pages that are online stay online." },
  newApps: { name: "New AI apps", text: "No AI app can be connected. Connected apps and API keys go on working." },
  teams: { name: "Teams", text: "Nobody can make a team or invite people. Teams that exist go on working, and members can still be removed." },
  apiKeys: { name: "Public API", text: "Every request to the public API is refused, and nobody can make a key. Short links, the website and AI assistants go on working." },
  uploads: { name: "CSV uploads", text: "Nobody can upload a file with links, and uploads that are running wait. Links they made go on working." },
} as const;

export type PauseName = keyof typeof pauses;
export const isPauseName = (name: unknown): name is PauseName => typeof name === "string" && Object.hasOwn(pauses, name);

export const PAUSED = {
  newLinks: "TapTrail has paused new links for a short time. Your links go on working. Try again later.",
  bioPages: "TapTrail has paused changes to bio pages for a short time. Your page stays as it is. Try again later.",
  newApps: "TapTrail has paused new app connections for a short time. Try again later.",
  teams: "TapTrail has paused new teams and invites for a short time. Your teams go on working. Try again later.",
  apiKeys: "TapTrail has paused the API for a short time. Your links go on working. Try again later.",
  uploads: "TapTrail has paused CSV uploads for a short time. Links you made go on working. Try again later.",
};

/** Asked for every new account, link and app, so a switch counts at once. */
export async function isPaused(name: PauseName): Promise<boolean> {
  const row = await db().pause.findUnique({ where: { name }, select: { since: true } });
  return row?.since != null;
}

/**
 * Read before a sign-in starts. Asking inside its transaction would need a second
 * connection, and in a rush everyone would hold one and wait for another.
 */
export const signUpsPaused = new AsyncLocalStorage<boolean>();
