import { GoogleButton } from "@/components/google-sign-in";
import { inlineLink } from "@/components/text-page";
import { currentUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { startSignIn } from "@/lib/sign-in/actions";
import { site } from "@/lib/site";

/** An empty account often means the wrong Google account. Accounts are never joined by themselves, so say which one this is. */
export async function MissingLinks() {
  const user = await currentUser();
  if (!user) return null;
  const contact = env().CONTACT_EMAIL;
  return (
    <div className="mx-auto mt-10 max-w-[52ch] border-t pt-6 text-sm text-muted-foreground">
      <p className="text-pretty">
        You are signed in as <strong className="font-semibold wrap-anywhere text-foreground">{user.email}</strong>. If you
        expected to see your links here, they may belong to another email address.
      </p>
      <form action={startSignIn} className="mt-4">
        <GoogleButton label="Use another Google account" />
      </form>
      <p className="mt-4 text-pretty">
        {contact ? (
          <>
            Still missing? Write to{" "}
            <a href={`mailto:${contact}?subject=${encodeURIComponent("My TapTrail links are missing")}`} className={inlineLink}>{contact}</a>{" "}
            and say which address you used before.
          </>
        ) : (
          <>
            Still missing? <a href={`${site.repo}/issues`} className={inlineLink}>Ask on GitHub</a>. Everyone can read
            it, so leave out your email address.
          </>
        )}
      </p>
    </div>
  );
}
