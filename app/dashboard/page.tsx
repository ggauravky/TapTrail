import type { Metadata } from "next";
import { Suspense } from "react";
import { StatsSkeleton } from "@/components/links-states";
import { NewLinkForm } from "@/components/new-link-form";
import { requireUserId } from "@/lib/auth";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Shorten a link" };

async function Shorten() {
  await requireUserId();
  return (
    <NewLinkForm
      host={new URL(env().NEXT_PUBLIC_APP_URL).host}
      siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""}
    />
  );
}

export default function DashboardPage() {
  return (
    <div className="py-6 lg:py-8">
      <h1 className="mb-6 text-3xl font-semibold tracking-tight sm:text-4xl">Shorten a link</h1>
      <Suspense fallback={<StatsSkeleton />}>
        <Shorten />
      </Suspense>
    </div>
  );
}
