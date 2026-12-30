import { AuthProvider } from "@/components/auth-provider";
import { Wordmark } from "@/components/wordmark";

/**
 * Clerk's form without its own card, with our fields and pill buttons. For `appearance.elements`.
 * Clerk's buttons set their own `--border`, so `border-border` would be black there.
 */
export const authForm = {
  rootBox: "w-full",
  cardBox: "w-full max-w-none overflow-visible rounded-none border-0 shadow-none!",
  card: "rounded-none border-0 bg-transparent px-0 py-0 shadow-none",
  headerTitle: "text-3xl font-semibold tracking-tight",
  headerSubtitle: "text-base text-muted-foreground",
  socialButtonsBlockButton: "h-11 rounded-full border border-foreground/15 bg-card shadow-none hover:bg-muted",
  socialButtonsBlockButtonText: "text-[0.9375rem] font-medium text-foreground",
  formFieldInput: "h-11 max-h-none rounded-lg border border-input text-base shadow-none",
  formButtonPrimary: "h-11 rounded-full text-[0.9375rem] shadow-none hover:bg-primary-hover",
  footer: "mt-6 bg-transparent bg-none",
  footerAction: "py-2",
};

type Props = { title: string; text: string; example: React.ReactNode; children: React.ReactNode };

/** The form on one side, and on wide screens a note about the product on the other. */
export function AuthShell({ title, text, example, children }: Props) {
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      <main id="main" className="flex flex-col px-5 py-4 sm:px-8 sm:py-6">
        <Wordmark />
        <div className="mx-auto flex w-full max-w-[25rem] flex-1 flex-col gap-6 py-10 sm:justify-center">
          <AuthProvider>{children}</AuthProvider>
        </div>
      </main>
      <aside aria-labelledby="note" className="hidden p-3 lg:flex">
        <div className="relative isolate flex flex-1 flex-col items-center justify-center overflow-hidden rounded-2xl border bg-muted px-10 py-12">
          <div aria-hidden="true" className="grid-lines absolute inset-0 -z-10" />
          <div className="w-full max-w-md">{example}</div>
          <h2 id="note" className="mt-12 max-w-[18ch] text-center text-title font-semibold text-balance">
            {title}
          </h2>
          <p className="mt-4 max-w-[42ch] text-center text-lg text-pretty text-muted-foreground">{text}</p>
        </div>
      </aside>
    </div>
  );
}
