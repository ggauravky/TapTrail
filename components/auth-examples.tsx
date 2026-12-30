import { ArrowUpRight, Check } from "lucide-react";
import { TrailMarker } from "@/components/trail-marker";

const card = "rounded-xl border bg-card shadow-lift";
const DAYS = [5, 9, 7, 12, 8, 14, 11, 17, 13, 19, 15, 22];
const total = DAYS.reduce((sum, day) => sum + day, 0);

/** Next to the sign-in form: one link and its clicks. The bars add up to the number. */
export function ClicksExample() {
  const most = Math.max(...DAYS);
  return (
    <div role="img" aria-label={`Example: the link open-day with ${total} clicks in ${DAYS.length} days`} className={`${card} p-6`}>
      <div className="flex items-center gap-3.5">
        <TrailMarker />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">open-day</span>
          <span className="block truncate text-sm text-muted-foreground">studio.example/open-day</span>
        </span>
        <span className="text-right">
          <span className="block text-2xl font-semibold tracking-tight tabular-nums">
            {total}
          </span>
          <span className="block text-sm text-muted-foreground">clicks</span>
        </span>
      </div>
      <div className="mt-6 flex h-28 items-end gap-1.5 border-b">
        {DAYS.map((clicks, day) => (
          <span key={day} className="flex-1 rounded-t-[3px] bg-trail" style={{ height: `${(clicks / most) * 100}%` }} />
        ))}
      </div>
    </div>
  );
}

/** Next to the sign-up form: asking an assistant for a link. */
export function AskExample() {
  return (
    <div role="img" aria-label="Example: you ask your AI assistant to shorten an address, and it answers with a short link">
      <p className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-md bg-primary px-5 py-3 text-primary-foreground">
        Shorten studio.example/open-day, it’s for our open day
      </p>
      <div className={`${card} mt-4 mr-8 rounded-bl-md p-5`}>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Check className="size-4 text-trail" />
          Short link made
        </p>
        <p className="mt-2 flex items-center gap-1 text-xl font-semibold tracking-tight">
          /open-day
          <ArrowUpRight className="size-4 text-muted-foreground" />
        </p>
        <p className="truncate text-sm text-muted-foreground">studio.example/open-day</p>
      </div>
    </div>
  );
}
