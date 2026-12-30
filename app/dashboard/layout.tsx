import type { Metadata } from "next";
import { AuthProvider } from "@/components/auth-provider";
import { AppHeader } from "@/components/site-header";
import { Toaster } from "@/components/toaster";
import { hiddenPage } from "@/lib/pages";

export const metadata: Metadata = hiddenPage;

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <AuthProvider>
      <AppHeader />
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-16 sm:px-6 sm:pt-12 sm:pb-24 lg:px-8">
        {children}
      </main>
      <Toaster />
    </AuthProvider>
  );
}
