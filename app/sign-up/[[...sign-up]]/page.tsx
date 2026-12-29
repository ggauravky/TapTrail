import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";
import { AuthShell } from "@/components/auth-shell";
import { inlineLink } from "@/components/text-page";
import { hiddenPage } from "@/lib/pages";

export const metadata: Metadata = { title: "Sign up", ...hiddenPage };

export default function SignUpPage() {
  return (
    <AuthShell>
      <Suspense fallback={<AuthFormSkeleton signUp />}>
        <SignUp fallback={<AuthFormSkeleton signUp />} />
      </Suspense>
      <p className="max-w-sm text-center text-sm text-muted-foreground">
        By creating an account, you agree to the <Link href="/terms" className={inlineLink}>terms of use</Link>. See
        also <Link href="/privacy" className={inlineLink}>Privacy</Link>.
      </p>
    </AuthShell>
  );
}
