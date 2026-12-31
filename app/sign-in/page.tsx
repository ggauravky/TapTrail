import type { Metadata } from "next";
import { ClicksExample } from "@/components/auth-examples";
import { AuthShell } from "@/components/auth-shell";
import { hiddenPage } from "@/lib/pages";

export const metadata: Metadata = { title: "Sign in", ...hiddenPage };

export default function SignInPage() {
  return (
    <AuthShell
      heading="Sign in to TapTrail"
      intro="Use your Google account, or a passkey you added before."
      hint="New here? Continue with Google, and your account is made. If you used an email code before, choose the Google account with that address, and your links are there."
      title="See how often your links are opened"
      text="Every short link keeps count of its visits, and leaves out bots and previews."
      example={<ClicksExample />}
      passkey
    />
  );
}
