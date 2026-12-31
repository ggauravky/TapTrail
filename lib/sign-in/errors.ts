export const SIGN_UPS_PAUSED = "sign_ups_paused";

/** What went wrong on the way to Google and back, in words that say what to do. Codes come from Better Auth and Google. */
const messages: Record<string, string> = {
  [SIGN_UPS_PAUSED]:
    "TapTrail is not taking new accounts right now. If you had one before, choose the Google account with that address. Otherwise try again later.",
  access_denied: "You left Google before you were signed in. Try again when you are ready.",
  account_not_linked:
    "There is already a TapTrail account with this email address, and Google has not confirmed that it is yours. Verify the address in your Google account, then try again.",
  email_not_found: "Google did not share an email address. TapTrail needs one to find your account.",
  too_many: "There were many sign-ins from your network. Wait ten minutes, then try again.",
};
const EXPIRED = "Signing in took too long, or your browser does not keep cookies. Allow cookies for this site, then try again.";
const OTHER = "Signing in did not work. Your links are safe. Try again in a moment.";

export function signInError(code: string | null | undefined): string | null {
  if (!code) return null;
  if (/^(?:state_|please_restart)/.test(code)) return EXPIRED;
  return Object.hasOwn(messages, code) ? messages[code] : OTHER;
}

/**
 * The answer of Google was used already: a reload, the back button, or two tabs. Someone
 * who is signed in by now does not need to read about it.
 */
export const usedAlready = (code: string | null): boolean => !!code && /^(?:state_|please_restart|invalid_code$)/.test(code);

/** Why an app could not start connecting. The first one is what an app from before Better Auth runs into. */
export function appProblem(code: string | null | undefined): { title: string; text: string } {
  if (code === "expired") {
    return { title: "This request is too old", text: "Go back to your app and connect it again. A request is good for ten minutes." };
  }
  if (code === "invalid_client" || code === "client_disabled") {
    return {
      title: "Add TapTrail to your app again",
      text: "The app uses an old connection that TapTrail does not know any more. Remove TapTrail from the app, add it again, and then connect.",
    };
  }
  return { title: "The app could not connect", text: "Its request to TapTrail was not complete. Start again from the app." };
}
