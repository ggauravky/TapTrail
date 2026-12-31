/** Shared by the pages and the server, so nothing here may need the server. */

export const PASSKEYS_MAX = 10;
export const PASSKEY_NAME_MAX = 60;

export type PasskeyProblem = "again" | "busy" | "expired" | "failed" | "full" | "gone" | "name" | "unknown";

/** What to say, and what to do next. "again" has its own box with the sign-in buttons. */
export const passkeyProblems: Record<Exclude<PasskeyProblem, "again">, string> = {
  busy: "There were many tries in a short time. Wait a few minutes, then try again.",
  expired: "That took longer than five minutes. Try again.",
  failed: "TapTrail could not finish this. Try again in a moment.",
  full: `You have ${PASSKEYS_MAX} passkeys, which is the limit. Remove one you no longer use first.`,
  gone: "This passkey was removed already.",
  name: `Use a name with 1 to ${PASSKEY_NAME_MAX} characters.`,
  unknown: "TapTrail does not know this passkey. It may have been removed from the account. Continue with Google instead.",
};

/** For when the browser itself stopped. It says the same for "cancelled" and for "nothing found". */
export const stopped = (error: unknown): string | null => {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "AbortError") return null;
  if (name === "InvalidStateError") return "This device already has a passkey for your account.";
  return "Your browser could not use a passkey here. Try another browser or device.";
};
