import { ClerkProvider } from "@clerk/nextjs";
import { shadcn } from "@clerk/ui/themes";

/**
 * Around the dashboard and sign-in pages only. The landing page checks the
 * session on the server, so visitors don't download Clerk's scripts there.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider
      appearance={{ cssLayerName: "components", theme: shadcn, variables: { colorInput: "var(--background)" } }}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/dashboard/start"
      signUpFallbackRedirectUrl="/dashboard/start"
      afterSignOutUrl="/"
    >
      {children}
    </ClerkProvider>
  );
}
