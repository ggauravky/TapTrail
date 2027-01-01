import Link from "next/link";
import { Enter } from "@/components/landing/enter";
import { person } from "@/lib/landing/sample";
import { PLAIN } from "@/lib/qr/design";
import { drawQr, MARGIN } from "@/lib/qr/draw";
import { cn } from "cn";

export const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";

/** Neighbours on the page never have the same ground. */
const grounds = {
  page: "bg-landing",
  white: "bg-card",
  tint: "bg-trail-tint",
  green: "bg-landing-green text-white",
  night: "dark bg-landing-night text-foreground",
};

/** One part of the landing page. `trail` is the dotted line beside it, from one paste box to the other. */
export function Part({ id, ground, trail = true, className, children }: { id: string; ground: keyof typeof grounds; trail?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("alone relative isolate py-20 sm:py-28 lg:py-32", grounds[ground], className)}>
      {trail ? <Trail /> : null}
      {children}
      <Enter />
    </section>
  );
}

export const Trail = ({ className }: { className?: string }) => (
  <span aria-hidden="true" className={cn("trail", className)}>
    <span className="trail-marks" />
  </span>
);

export const Heading = ({ id, title, centred = false, soft = "text-muted-foreground", children }: { id: string; title: string; centred?: boolean; soft?: string; children?: React.ReactNode }) => (
  <div className={cn("max-w-2xl", centred && "mx-auto text-center")} data-enter="">
    <h2 id={`${id}-title`} className="text-title font-semibold text-balance">
      {title}
    </h2>
    {children ? <p className={cn("mt-4 text-lg text-pretty", soft)}>{children}</p> : null}
  </div>
);

/** A quiet link under a part, mostly to its guide. */
export const More = ({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) => (
  <Link
    href={href as never}
    prefetch={false}
    className={cn("inline-flex min-h-11 items-center rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60", className)}
  >
    {children}
  </Link>
);

/** For labels that hold a radio button. Only one of a group is chosen, and no script is needed. */
export const choice =
  "relative flex min-h-11 cursor-pointer items-center justify-center rounded-full px-5 font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/60 dark:has-checked:bg-accent";

export const Sample = ({ className }: { className?: string }) => <p className={cn("text-sm text-muted-foreground", className)}>Sample data</p>;

export const Phone = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <div className={cn("rounded-[2.5rem] bg-landing-night p-2 shadow-float ring-1 ring-white/10", className)}>
    <div className="size-full overflow-hidden rounded-[2rem] bg-background text-foreground">{children}</div>
  </div>
);

// It leads to TapTrail itself, because nobody owns the sample address and somebody may scan it.
const { size, shapes } = drawQr(person.site, PLAIN);
const box = size - 2 * MARGIN;
const CODE_ID = "sample-code";

/** Drawn once on the page, then used wherever the code of the sample link is shown. */
export const CodeShape = () => (
  <svg aria-hidden="true" width="0" height="0" className="absolute">
    <symbol id={CODE_ID} viewBox={`0 0 ${box} ${box}`}>
      <path d={shapes.map(({ d }) => d).join("")} fillRule="evenodd" />
    </symbol>
  </svg>
);
export const SampleCode = ({ className }: { className?: string }) => (
  <svg viewBox={`0 0 ${box} ${box}`} shapeRendering="crispEdges" aria-hidden="true" className={cn("block w-full fill-current", className)}>
    <use href={`#${CODE_ID}`} />
  </svg>
);

export const Bars = ({ values, className }: { values: readonly number[]; className?: string }) => (
  <span aria-hidden="true" data-enter="bars" className={cn("flex items-end gap-1.5", className)}>
    {values.map((value, index) => (
      <span key={index} className="flex-1 origin-bottom rounded-t-[3px] bg-trail" style={{ height: `${(value / Math.max(...values)) * 100}%` }} />
    ))}
  </span>
);
