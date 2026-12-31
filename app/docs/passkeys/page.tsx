import type { Metadata } from "next";
import { DocsPage } from "@/components/docs-page";
import { Section } from "@/components/text-page";
import { pageMetadata, pages } from "@/lib/pages";
import { PASSKEYS_MAX } from "@/lib/sign-in/passkeys";

export const metadata: Metadata = pageMetadata(pages.passkeys);

export default function PasskeysPage() {
  return (
    <DocsPage page={pages.passkeys}>
      <p className="mt-6">
        A passkey lets you sign in with your fingerprint, face or screen lock. It is a second way into an account you already
        have. A new account always starts with Google.
      </p>

      <Section title="Add a passkey">
        <ol>
          <li>Sign in with Google and open “Account” from the menu with your picture or initial.</li>
          <li>Press “Add a passkey”. If you signed in a while ago, TapTrail first asks you to sign in again.</li>
          <li>Follow your device. It asks for your fingerprint, face or PIN.</li>
          <li>Give the passkey a name, so you know later where it is.</li>
        </ol>
        <p>You can have up to {PASSKEYS_MAX} passkeys, for example one for your phone and one for your computer.</p>
      </Section>

      <Section title="Sign in with it">
        <p>
          On the sign-in page, press “Sign in with passkey” and choose your account. “Continue with Google” goes on working,
          so you are not locked out if you lose the device.
        </p>
      </Section>

      <Section title="Remove a passkey">
        <p>
          Press “Remove” beside it on the Account page. TapTrail erases it and no longer accepts it. Your device may still
          list it. Delete it there too, in the settings for passwords and passkeys.
        </p>
      </Section>

      <Section title="What TapTrail stores">
        <p>
          Your fingerprint, face and PIN stay on your device. TapTrail keeps only the public half of the passkey, which cannot
          be used to sign in, and details such as its name and the day you added it.
        </p>
      </Section>

      <Section title="If it does not work">
        <ul>
          <li>“This device already has a passkey”: use the one you have, or remove it first.</li>
          <li>Nothing is found: the passkey is on another device or in another password manager.</li>
          <li>TapTrail does not know the passkey: it was removed from the account. Continue with Google and add a new one.</li>
        </ul>
      </Section>
    </DocsPage>
  );
}
