import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthFormSkeleton } from "@/components/auth-form-skeleton";
import { AskExample } from "@/components/auth-examples";
import { AuthShell, authForm } from "@/components/auth-shell";
import { inlineLink } from "@/components/text-page";
import { hiddenPage } from "@/lib/pages";

export const metadata: Metadata = { title: "Sign up", ...hiddenPage };

export default function SignUpPage() {
  return (
    <AuthShell
      title="Make a short link by asking for it"
      text="Use the website or your own AI assistant. Every link comes with a QR code and click counts."
      example={<AskExample />}
    >
      <Suspense fallback={<AuthFormSkeleton signUp />}>
        <SignUp appearance={{ elements: authForm }} fallback={<AuthFormSkeleton signUp />} />
      </Suspense>
      <p className="text-center text-balance text-sm text-muted-foreground">
        By creating an account, you agree to the <Link href="/terms" className={inlineLink}>terms of use</Link>. See
        also <Link href="/privacy" className={inlineLink}>Privacy</Link>.
      </p>
    </AuthShell>
  );
}
