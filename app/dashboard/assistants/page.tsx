import type { Metadata } from "next";
import { Suspense } from "react";
import { ApiKeys } from "@/components/api-keys";
import { PageHead } from "@/components/page-head";
import { Skeleton } from "@/components/ui/skeleton";
import { siteUrl } from "@/lib/app-url";
import { requireUserId } from "@/lib/auth";
import { listConnections, listKeys } from "@/lib/keys/queries";

export const metadata: Metadata = { title: "Assistants" };

async function Keys() {
  const userId = await requireUserId();
  const [keys, connections] = await Promise.all([listKeys(userId), listConnections(userId)]);
  return <ApiKeys keys={keys} connections={connections} endpoint={new URL("/api/mcp", siteUrl()).href} />;
}

export default function AssistantsPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHead
        title="Assistants"
        text="Let your AI assistant work with your links. Connect it with an API key from here, or sign in from the app if it offers that. It can only reach your own account."
      />
      <Suspense
        fallback={
          <div role="status">
            <span className="sr-only">Loading</span>
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        }
      >
        <Keys />
      </Suspense>
    </div>
  );
}
