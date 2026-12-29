import type { Metadata } from "next";
import { LoopActions } from "@/components/loop-stop";
import { MessagePage } from "@/components/message-page";
import { hiddenPage } from "@/lib/pages";

export const metadata: Metadata = { title: "Sign-in problem", ...hiddenPage };

/** Without Clerk, so nothing on this page can send the browser away again. */
export default function SignInProblemPage() {
  return (
    <MessagePage
      title="We stopped this page from reloading"
      text={
        <>
          <p>TapTrail could not tell whether you are signed in, so it kept asking. Your links are safe and keep working.</p>
          <p className="mt-4 text-base">
            If it happens again, allow cookies for this site in your browser, and check that the date and time on your
            device are right.
          </p>
        </>
      }
    >
      <LoopActions />
    </MessagePage>
  );
}
