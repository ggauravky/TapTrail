"use client";

import { RefreshCw } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { LocalTime } from "@/components/local-time";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/answer";
import { checkNow, setChecks } from "@/lib/checks/actions";
import { FAILED_DAYS, isBroken, reasonText, type LinkCheckView } from "@/lib/checks/result";
import { cn } from "cn";

/** The finding in one line, and what it rests on in the next. */
function words(check: LinkCheckView, on: boolean): [title: string, text: string] {
  const why = check.reason ? reasonText(check.reason, check.status) : "";
  if (check.paused) return ["Checks are off", "TapTrail does not look at the page behind this link."];
  if (!check.result) {
    return ["Not checked yet", on ? "TapTrail looks at it during the next nights." : "Links that are off, expired or used up are not checked on their own."];
  }
  if (isBroken(check)) return ["This link looks broken", `${why} It failed on ${check.failedDays} days. The link itself still works, so you can change where it leads.`];
  if (check.result === "failed") {
    return ["The last check failed", `${why} That is day ${check.failedDays} of ${FAILED_DAYS}. After day ${FAILED_DAYS} the link is marked as broken.`];
  }
  if (check.result === "unknown") return ["No clear answer", why];
  return ["The page answers", "The last check found nothing wrong."];
}

/** What the broken link check found for one link, with "Check now" and a switch. */
export function LinkCheck({ id, check, on, canEdit }: { id: string; check: LinkCheckView; on: boolean; canEdit: boolean }) {
  const [paused, setPaused] = useOptimistic(check.paused);
  const [checking, look] = useTransition();
  const [, start] = useTransition();
  const shown = { ...check, paused };
  const broken = isBroken(shown);
  const [title, text] = words(shown, on);
  const run = () =>
    look(async () => {
      const reply = await answer(checkNow(id));
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
    });
  const toggle = () =>
    start(async () => {
      setPaused(!paused);
      const reply = await answer(setChecks(id, paused));
      if (reply.message) toast(reply.message, reply.ok ? "done" : "error");
    });

  return (
    <section
      aria-labelledby="check"
      className={cn("rounded-xl border bg-card p-4 shadow-card sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-5", broken && "border-destructive/50")}
    >
      <div className="min-w-0">
        <h2 id="check" className={cn("text-lg font-semibold", broken && "text-destructive")}>
          {title}
        </h2>
        <p className="mt-0.5 max-w-[65ch] text-pretty text-muted-foreground">{text}</p>
        {check.checkedAt && !paused ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Last checked <LocalTime iso={check.checkedAt} />
          </p>
        ) : null}
      </div>
      <div hidden={!canEdit} className="mt-4 flex shrink-0 flex-wrap gap-2 sm:mt-0">
        {paused ? null : (
          <Button variant="outline" disabled={checking} onClick={run}>
            <RefreshCw aria-hidden="true" className={cn(checking && "motion-safe:animate-spin")} />
            {checking ? "Checking…" : "Check now"}
          </Button>
        )}
        <Button variant="ghost" disabled={checking} onClick={toggle}>
          {paused ? "Turn checks on" : "Turn checks off"}
        </Button>
      </div>
    </section>
  );
}
