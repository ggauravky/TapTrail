import { LocalTime } from "@/components/local-time";
import { panel } from "@/components/stats";
import { cn } from "cn";

const number = new Intl.NumberFormat("en");

/** One bar for each hour, the newest on the right. Pointing at one, or reaching it with Tab, shows its time and count. */
export function HourChart({ hours }: { hours: { hour: string; count: number }[] }) {
  const most = Math.max(...hours.map(({ count }) => count));
  if (most === 0) return <p className={cn(panel, "px-5 py-8 text-center text-muted-foreground")}>Nothing in the last 24 hours.</p>;
  return (
    <div className={cn(panel, "p-4 sm:p-5")}>
      <p className="text-sm text-muted-foreground">Most in one hour: {number.format(most)}</p>
      <ol aria-label="Suspicious requests for each hour" className="mt-3 flex h-36 items-stretch border-b">
        {hours.map(({ hour, count }, index) => (
          <li
            key={hour}
            tabIndex={0}
            className="group relative flex flex-1 items-end justify-center rounded-t-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/60"
          >
            <span
              aria-hidden="true"
              className="w-3/5 max-w-5 rounded-t-[4px] bg-trail"
              style={{ height: count === 0 ? 0 : `max(3px, ${(count / most) * 100}%)` }}
            />
            <span
              className={cn(
                "pointer-events-none absolute bottom-full z-10 mb-1 rounded-lg border bg-popover px-2.5 py-1.5 text-sm whitespace-nowrap opacity-0 shadow-float group-hover:opacity-100 group-focus-visible:opacity-100",
                // Stays inside the panel at both ends.
                index < 6 ? "left-0" : index > 17 ? "right-0" : undefined,
              )}
            >
              <strong className="tabular-nums">{number.format(count)}</strong> <LocalTime iso={hour} />
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 flex justify-between text-sm text-muted-foreground">
        <span>24 hours ago</span>
        <span>Now</span>
      </p>
    </div>
  );
}
