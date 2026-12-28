import { CopyButton } from "@/components/copy-button";
import { PLACEHOLDER } from "@/lib/keys/connect";

/** A command or address to copy. The place of the key is marked, so nobody runs it unchanged. */
export function Command({ text, label, what }: { text: string; label: string; what: string }) {
  const [start, end] = text.split(PLACEHOLDER);
  return (
    <div className="overflow-hidden rounded-xl bg-[#101412] text-[#e8eeea] dark:border">
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-white/15 py-1.5 pr-1.5 pl-4 sm:pl-5">
        <p className="pt-[0.15em] font-semibold">{label}</p>
        <CopyButton text={text} label={what} className="bg-white/10 hover:bg-white/20" />
      </div>
      <code className="block px-4 py-4 font-mono text-[0.9375rem] leading-relaxed wrap-anywhere sm:px-5 sm:py-5 sm:text-base">
        {start}
        {end === undefined ? null : (
          <>
            <mark className="rounded-[3px] bg-marker px-1 font-bold text-[#15201a]">{PLACEHOLDER}</mark>
            {end}
          </>
        )}
      </code>
    </div>
  );
}
