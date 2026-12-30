import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";
import { ClicksExample } from "@/components/auth-examples";
import { AuthShell, authForm } from "@/components/auth-shell";
import { LoopStop } from "@/components/loop-stop";
import { hiddenPage } from "@/lib/pages";

export const metadata: Metadata = { title: "Sign in", ...hiddenPage };

export default function SignInPage() {
  return (
    <AuthShell
      title="See how often your links are opened"
      text="Every short link keeps count of its visits, and leaves out bots and previews."
      example={<ClicksExample />}
    >
      <Suspense fallback={<AuthFormSkeleton />}>
        <LoopStop>
          <SignIn appearance={{ elements: authForm }} fallback={<AuthFormSkeleton />} />
        </LoopStop>
      </Suspense>
    </AuthShell>
  );
}
