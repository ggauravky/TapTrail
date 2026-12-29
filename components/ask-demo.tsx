import { Power } from "lucide-react";
import { TrailMarker } from "@/components/trail-marker";
import { presets } from "@/lib/qr/design";
import { drawQr } from "@/lib/qr/draw";
import { toSvg } from "@/lib/qr/svg";
import { cn } from "cn";

// A real link, so visitors who type it or scan the code end up at a real page.
const NAME = "gaurav-portfolio";
/** They add up to the 42 clicks below. */
const WEEK = [4, 6, 5, 9, 3, 7, 8];
const total = WEEK.reduce((sum, clicks) => sum + clicks, 0);

const tip = "[clip-path:polygon(0_0,calc(100%-1.25rem)_0,100%_50%,calc(100%-1.25rem)_100%,0_100%)]";
const Small = ({ children }: { children: React.ReactNode }) => (
  <span className="mt-1 block text-[0.9375rem] leading-snug text-[#4b5a52]">{children}</span>
);

/** Every line follows after the one before. Without animation, or before it, the text is simply there. */
const after = (step: number) => ({ animationDelay: `${250 + step * 260}ms` });

function Turn({ step, ask, lang, extra, className, children }: { step: number; ask: string; lang?: string; extra?: string; className?: string; children: React.ReactNode }) {
  return (
    <li>
      <p
        className="ml-auto w-fit max-w-[88%] animate-rise rounded-2xl rounded-br-sm border border-white/35 bg-white/12 px-4 pt-2.5 pb-2 text-lg leading-snug"
        style={after(step * 2)}
      >
        <span className="sr-only">You: </span>
        <span lang={lang}>{ask}</span>
        {extra ? <span className="block text-base text-white/80 underline underline-offset-4">{extra}</span> : null}
      </p>
      <div className="relative mt-2.5 animate-arrive pl-8 sm:pl-10" style={after(step * 2 + 1)}>
        <TrailMarker className="absolute top-1/2 left-0 h-8 w-4 -translate-y-1/2 rounded-[3px] bg-white" />
        <div className={cn("flex min-h-18 items-center gap-3 sm:gap-4 rounded-lg bg-white py-3 pr-9 pl-4 text-[#15201a] sm:pl-5 dark:bg-[#e8eeea]", tip, className)}>
          <span className="sr-only">Assistant: </span>
          {children}
        </div>
      </div>
    </li>
  );
}

/**
 * A conversation as a trail: every answer is one of the site's signposts. The
 * answers hold only what the tools in lib/mcp/tools.ts return. Plain HTML and
 * CSS, so it can be read before any script has loaded.
 */
export function AskDemo({ origin, host }: { origin: string; host: string }) {
  return (
    <figure className="min-w-0">
      <div className="relative">
        {/* The trail from one mark to the next. */}
        <span aria-hidden="true" className="absolute top-16 bottom-9 left-[0.4375rem] border-l-2 border-dashed border-white/45" />
        <ol className="relative space-y-4 sm:space-y-5">
          <Turn step={0} ask="Shorten this, it’s my portfolio" extra="gaurav.example/work">
            <span className="min-w-0">
              <span className="block text-xl leading-tight font-semibold tracking-tight wrap-anywhere sm:text-2xl">/{NAME}</span>
              <Small>Created on {host}</Small>
            </span>
          </Turn>
          <Turn step={1} ask="Make a QR code for it" className="sm:mr-[6%]">
            <span
              role="img"
              aria-label={`QR code that opens ${host}/${NAME}`}
              className="size-18 shrink-0 sm:size-20 [&>svg]:size-full"
              dangerouslySetInnerHTML={{ __html: toSvg(drawQr(`${origin}/${NAME}`, presets[0].design), null) }}
            />
            <span className="min-w-0">
              <span className="block text-lg leading-tight font-semibold">PNG, 1024 px wide</span>
              <Small>Scans are counted apart.</Small>
            </span>
          </Turn>
          <Turn step={2} ask="How many clicks this week?">
            <span className="min-w-0 flex-1">
              <span className="block text-xl leading-tight font-semibold tracking-tight sm:text-2xl">{total} clicks</span>
              <Small>31 in the 7 days before</Small>
            </span>
            <span aria-hidden="true" className="flex h-12 shrink-0 items-end gap-1">
              {WEEK.map((clicks, day) => (
                <span key={day} className="w-2.5 rounded-t-[2px] bg-[#1c5a43]" style={{ height: `${(clicks / Math.max(...WEEK)) * 100}%` }} />
              ))}
            </span>
          </Turn>
          <Turn step={3} ask="Ab ye link band kar do" lang="hi-Latn" className="sm:mr-[10%]">
            <Power aria-hidden="true" className="size-6 shrink-0 text-[#1c5a43]" strokeWidth={2.25} />
            <span className="min-w-0">
              <span className="block text-lg leading-tight font-semibold">The link is off</span>
              <Small>Nothing is deleted. You can turn it on again.</Small>
            </span>
          </Turn>
        </ol>
      </div>
      <figcaption className="mt-5 pl-8 text-[0.9375rem] text-white/85 sm:pl-10">Example conversation with sample numbers</figcaption>
    </figure>
  );
}
