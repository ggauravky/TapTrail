import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";
import { AuthShell } from "@/components/auth-shell";
import { LoopStop } from "@/components/loop-stop";
import { hiddenPage } from "@/lib/pages";

export const metadata: Metadata = { title: "Sign in", ...hiddenPage };

export default function SignInPage() {
  return (
    <AuthShell>
      <Suspense fallback={<AuthFormSkeleton />}>
        <LoopStop>
          <SignIn fallback={<AuthFormSkeleton />} />
        </LoopStop>
      </Suspense>
    </AuthShell>
  );
}
