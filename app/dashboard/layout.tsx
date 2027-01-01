import type { Metadata } from "next";
import { Suspense } from "react";
import { PendingLink } from "@/components/pending-link";
import { AppHeader } from "@/components/site-header";
import { Toaster } from "@/components/toaster";
import { appHost } from "@/lib/links/short-url";
import { hiddenPage } from "@/lib/pages";

export const metadata: Metadata = hiddenPage;

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <>
      <AppHeader />
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-16 sm:px-6 sm:pt-12 sm:pb-24 lg:px-8">
        {children}
      </main>
      <Suspense>
        <PendingLink host={appHost()} />
      </Suspense>
      <Toaster />
    </>
  );
}
