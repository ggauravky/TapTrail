import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppQuestion } from "@/components/app-question";
import { inlineLink } from "@/components/text-page";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { currentUser } from "@/lib/auth";
import { hiddenPage } from "@/lib/pages";
import { appQuery } from "@/lib/sign-in/app-query";
import { readAppRequest } from "@/lib/sign-in/app-request";
import { appProblem } from "@/lib/sign-in/errors";

export const metadata: Metadata = { title: "Connect an app", ...hiddenPage };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function AllowPage({ searchParams }: { searchParams: Search }) {
  return (
    <main id="main" className="flex flex-1 flex-col px-5 py-4 sm:px-8 sm:py-6">
      <Wordmark />
      <div className="mx-auto flex w-full max-w-[27rem] flex-1 flex-col py-10 sm:justify-center">
        <Suspense fallback={<Waiting />}>
          <Question searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Question({ searchParams }: { searchParams: Search }) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(await searchParams)) for (const one of [value ?? []].flat()) params.append(name, one);
  const query = appQuery(params);
  if (!query) return <Problem code={params.get("error")} />;
  const user = await currentUser();
  if (!user) redirect(`/sign-in?${query}`);
  const app = await readAppRequest(query);
  return app ? <AppQuestion app={app} query={query} person={user.id} email={user.email} /> : <Problem code="expired" />;
}

function Problem({ code }: { code: string | null }) {
  const { title, text } = appProblem(code);
  return (
    <div className="text-center">
      <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
      <p className="mt-3 text-pretty text-muted-foreground">{text}</p>
      <div className="mt-8 flex flex-col gap-3">
        <Link href="/docs/mcp" className={buttonVariants({ size: "lg" })}>
          How to connect an app
        </Link>
        <Link href="/dashboard/assistants" className={`${inlineLink} mx-auto py-2 text-sm`}>
          See your connected apps
        </Link>
      </div>
    </div>
  );
}

/** As tall as the question, so nothing jumps when it comes. */
const Waiting = () => (
  <div role="status" className="flex animate-pulse flex-col items-center motion-reduce:animate-none">
    <span className="sr-only">Loading</span>
    <div className="h-9 w-4/5 rounded-lg bg-muted" />
    <div className="mt-3 h-6 w-3/5 rounded-lg bg-muted" />
    <div className="mt-8 h-80 w-full rounded-2xl bg-muted" />
    <div className="mt-6 h-12 w-full rounded-xl bg-muted" />
  </div>
);
