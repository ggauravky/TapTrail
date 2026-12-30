import type { Metadata } from "next";
import { AuthProvider } from "@/components/auth-provider";
import { AdminHeader } from "@/components/site-header";
import { Toaster } from "@/components/toaster";
import { hiddenPage } from "@/lib/pages";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | TapTrail admin" },
  ...hiddenPage,
};

/** Holds no data. proxy.ts and every page check for an admin themselves. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <AuthProvider>
      <AdminHeader />
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-16 sm:px-6 sm:pt-12 sm:pb-24 lg:px-8">
        {children}
      </main>
      <Toaster />
    </AuthProvider>
  );
}
