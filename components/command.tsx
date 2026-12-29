import { Fragment } from "react";
import { CopyButton } from "@/components/copy-button";
import { PLACEHOLDER } from "@/lib/keys/connect";

/** A command or address to copy. The place of the key is marked, so nobody runs it unchanged. */
export function Command({ text, label, what }: { text: string; label: string; what: string }) {
  return (
    <div className="overflow-hidden dark rounded-xl border bg-card text-foreground">
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-b py-1.5 pr-1.5 pl-4 sm:pl-5">
        <div className="font-medium">{label}</div>
        <CopyButton text={text} label={what} className="bg-accent hover:bg-input/50" />
      </div>
      <code className="block px-4 py-4 font-mono text-[0.9375rem] leading-relaxed whitespace-pre-wrap wrap-anywhere sm:px-5 sm:py-5 sm:text-base">
        {text.split(PLACEHOLDER).map((part, index) => (
          <Fragment key={index}>
            {index > 0 ? (
              <mark className="rounded-[3px] bg-trail px-1 font-semibold text-background">{PLACEHOLDER}</mark>
            ) : null}
            {part}
          </Fragment>
        ))}
      </code>
    </div>
  );
}
