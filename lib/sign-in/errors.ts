/** What went wrong on the way to Google and back, in words that say what to do. Codes come from Better Auth and Google. */
const messages: Record<string, string> = {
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
