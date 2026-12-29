import { count } from "@/components/admin";
import { Breakdown, ChartPanel, panel, StatStrip, trend, type Stat } from "@/components/stats";
import type { Use } from "@/lib/admin/assistants";
import { toolLabel } from "@/lib/mcp/tool-names";
import type { Range } from "@/lib/stats/series";
import { cn } from "cn";

const number = new Intl.NumberFormat("en");
const short = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/** Rounded, because an exact number would look like a real count. */
export const tokens = (amount: number) => `About ${short.format(amount)}`;
const time = (ms: number) => (ms < 1000 ? `${number.format(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

/** The figures, chart, tools and apps that the overview and the page of one person share. */
export function AssistantUse({ use, range, first }: { use: Use; range: Range; first: Stat[] }) {
  const { now, before } = use;
  const all = now.written + now.read;
  const most = Math.max(1, ...use.tools.map((tool) => tool.tokens));
  return (
    <div className="space-y-6">
      <StatStrip
        stats={[
          ...first,
          { label: "Tool calls", value: number.format(now.calls), note: trend(now.calls, before.calls, range) },
          {
            label: "Not done",
            value: number.format(now.failed),
            note: now.calls > 0 ? `${Math.round((now.failed / now.calls) * 100)}% of calls` : "No calls yet",
          },
          { label: "Links made", value: number.format(now.links), note: trend(now.links, before.links, range) },
          {
            label: "Estimated tokens",
            value: short.format(all),
            note: `${short.format(now.read)} read, ${short.format(now.written)} written`,
          },
        ]}
      />
      <p className="max-w-[75ch] text-sm text-pretty text-muted-foreground">
        Tokens are an estimate: the text assistants exchanged with TapTrail, at four characters each. What a person’s
        assistant used in total is known only to the company that runs it. “Not done” also covers normal answers, such as
        a name that is taken.
      </p>
      <ChartPanel
        kind="calls"
        className="h-44 lg:h-52"
        stats={{ series: use.series, clicks: now.calls, skipped: 0 }}
        empty={{ title: "No calls in this period", text: "Calls show up here as soon as an assistant works with links." }}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className={cn(panel, "min-w-0 overflow-hidden")}>
          <h3 className="px-4 pt-4 text-lg font-semibold sm:px-5 sm:pt-5">Tools</h3>
          {use.tools.length === 0 ? (
            <p className="px-4 pt-3 pb-5 text-muted-foreground sm:px-5">Nothing in this period.</p>
          ) : (
            <ul className="mt-2 divide-y">
              {use.tools.map((tool) => (
                <li key={tool.tool} className="px-4 py-3 sm:px-5">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="min-w-0 font-semibold">{toolLabel(tool.tool)}</p>
                    <p className="shrink-0 text-sm tabular-nums">{tokens(tool.tokens)} tokens</p>
                  </div>
                  <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-[2px] bg-muted">
                    <div className="h-full min-w-0.5 rounded-[2px] bg-trail" style={{ width: `${(tool.tokens / most) * 100}%` }} />
                  </div>
                  <p className="mt-1.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground tabular-nums">
                    <span>{count(tool.calls, "call")}</span>
                    {tool.failed > 0 ? <span>{number.format(tool.failed)} not done</span> : null}
                    <span>{time(tool.average)} on average</span>
                    <span>Slowest {time(tool.slowest)}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <Breakdown
          title="Apps"
          unit="Calls"
          total={now.calls}
          shares={use.apps.map(({ app, calls }) => ({ label: app, clicks: calls }))}
          note={use.apps.length > 0 ? "As the app names itself. If a key was used by two apps on one day, the last one counts." : undefined}
        />
      </div>
    </div>
  );
}
