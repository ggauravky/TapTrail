import type { Metadata } from "next";
import { AskExample } from "@/components/auth-examples";
import { AuthShell } from "@/components/auth-shell";
import { hiddenPage } from "@/lib/pages";

export const metadata: Metadata = { title: "Sign up", ...hiddenPage };

export default function SignUpPage() {
  return (
    <AuthShell
      heading="Create your account"
      intro="All you need is a Google account. There is no password to remember."
      hint="Already have an account? The same button signs you in."
      title="Make a short link by asking for it"
      text="Use the website or your own AI assistant. Every link comes with a QR code and click counts."
      example={<AskExample />}
    />
  );
}
