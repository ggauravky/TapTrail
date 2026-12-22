import type { Share } from "@/lib/stats/queries";

const number = new Intl.NumberFormat("en");

/** Ranked list with thin bars; the bar repeats the number beside it. */
export function Shares({ title, shares }: { title: string; shares: Share[] }) {
  const most = Math.max(1, ...shares.map((share) => share.clicks));
  return (
    <section className="min-w-0">
      <h3 className="text-lg font-semibold">{title}</h3>
      <ol className="mt-3 space-y-3">
        {shares.map((share) => (
          <li key={share.label}>
            <div className="flex justify-between gap-4">
              <span className="truncate">{share.label}</span>
              <span className="tabular-nums">
                {number.format(share.clicks)}
                <span className="sr-only"> clicks</span>
              </span>
            </div>
            <div aria-hidden="true" className="mt-1 h-1.5 rounded-[2px] bg-muted">
              <div
                className="h-full rounded-[2px] bg-trail"
                style={{ width: `${(share.clicks / most) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
