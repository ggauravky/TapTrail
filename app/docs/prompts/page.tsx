import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { DocsPage } from "@/components/docs-page";
import { inlineLink, Section } from "@/components/text-page";
import { promptGroups, type Prompt } from "@/lib/docs/prompts";
import { pageMetadata, pages } from "@/lib/pages";

export const metadata: Metadata = pageMetadata(pages.prompts);

const Prompts = ({ prompts }: { prompts: Prompt[] }) => (
  <div className="mt-5 divide-y rounded-xl border">
    {prompts.map(({ ask, get }) => (
      <div key={ask} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:px-5">
        <div className="min-w-0">
          <div className="font-medium wrap-anywhere">{ask}</div>
          <div className="mt-1 text-base text-muted-foreground">{get}</div>
        </div>
        <CopyButton text={ask} label="Copy" className="w-fit shrink-0 border text-base hover:bg-muted" />
      </div>
    ))}
  </div>
);

export default function PromptsPage() {
  return (
    <DocsPage page={pages.prompts}>
      <p className="mt-6">
        Copy a prompt, change the address and the names, and send it to your assistant. You need no special words. If the
        assistant does not use TapTrail, add “with TapTrail”.
      </p>
      <p className="mt-3">
        Not connected yet?{" "}
        <Link href={pages.mcp.path} prefetch={false} className={inlineLink}>
          Connect your AI assistant
        </Link>{" "}
        first.
      </p>
      {promptGroups.map(({ name, about, prompts }) => (
        <Section key={name} title={name}>
          {about ? <p>{about}</p> : null}
          <Prompts prompts={prompts} />
        </Section>
      ))}
    </DocsPage>
  );
}
