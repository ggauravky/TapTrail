import { AuthProvider } from "@/components/auth-provider";
import { Wordmark } from "@/components/wordmark";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main
      id="main"
      className="flex flex-1 flex-col items-center gap-8 px-5 py-10 sm:justify-center"
    >
      <Wordmark />
      <AuthProvider>{children}</AuthProvider>
    </main>
  );
}
