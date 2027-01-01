import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ApiTokens } from "@/components/api-tokens";
import { MessagePanel } from "@/components/message-panel";
import { PageHead } from "@/components/page-head";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { listTokens } from "@/lib/api/queries";
import { siteUrl } from "@/lib/app-url";
import { may } from "@/lib/teams/roles";
import { requireSpace } from "@/lib/teams/space";

export const metadata: Metadata = { title: "API" };

async function Tokens() {
  const space = await requireSpace();
  if (!may(space.role, "manage")) {
    return (
      <MessagePanel heading="h2" title="Only owners of the team manage its API keys" text="Ask an owner for a key, or switch to your own links at the top to make one of your own.">
        <Link href="/docs/api" className={buttonVariants({ variant: "outline", size: "lg" })}>Read the documentation</Link>
      </MessagePanel>
    );
  }
  return <ApiTokens key={space.id} tokens={await listTokens(space.id)} endpoint={new URL("/api/v1", siteUrl()).href} team={space.team?.name ?? null} />;
}

export default function ApiPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title="API" text="Make links and read their numbers from your own programs. A key reaches only the links you see right now: your own, or those of the team you work in." />
      <Suspense
        fallback={
          <div role="status">
            <span className="sr-only">Loading</span>
            <Skeleton className="h-96 w-full rounded-xl" />
          </div>
        }
      >
        <Tokens />
      </Suspense>
    </div>
  );
}
