"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { panel } from "@/components/panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { cancelImport, runBatch } from "@/lib/imports/actions";
import type { Progress } from "@/lib/imports/queries";
import { cn } from "cn";

const LOST = "The connection was lost. Nothing is made twice, so just go on.";
const number = new Intl.NumberFormat("en");

export function ImportProgress({ first, go, canEdit }: { first: Progress; go: boolean; canEdit: boolean }) {
  const router = useRouter();
  const [progress, setProgress] = useState(first);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** Turned off to stop after the step that is on its way. */
  const on = useRef(false);

  const run = useCallback(async () => {
    if (on.current) return;
    on.current = true;
    setRunning(true);
    setMessage(null);
    try {
      while (on.current) {
        const reply = await runBatch(first.id);
        if ("progress" in reply) setProgress(reply.progress);
        if (reply.message) setMessage(reply.message);
        if (reply.message || !("progress" in reply) || reply.progress.state !== "waiting") break;
      }
    } catch {
      setMessage(LOST);
    }
    on.current = false;
    setRunning(false);
    router.refresh(); // For the list of problems.
  }, [first.id, router]);

  useEffect(() => {
    if (!go) return;
    // Only right after the upload. Coming back later, people decide themselves.
    window.history.replaceState(null, "", window.location.pathname);
    const soon = setTimeout(() => void run(), 0);
    return () => clearTimeout(soon);
  }, [go, run]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (on.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      on.current = false;
      window.removeEventListener("beforeunload", warn);
    };
  }, []);

  const stop = async () => {
    on.current = false;
    try {
      const reply = await cancelImport(first.id);
      if ("progress" in reply) setProgress(reply.progress);
      else setMessage(reply.message);
    } catch {
      setMessage(LOST);
    }
  };

  const { state, total, made, failed } = progress;
  const done = made + failed;
  const left = total - done;
  const title = state === "done" ? (failed === 0 ? "All links are made" : `${number.format(made)} of ${number.format(total)} links are made`) : state === "stopped" ? "You stopped this upload" : running ? "Making your links…" : "This upload is not finished";
  return (
    <section className={cn(panel, "p-5 sm:p-6")}>
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      <div role="progressbar" aria-label="Rows done" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-valuetext={`${done} of ${total} rows`} className="mt-5 h-2.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full origin-left rounded-full bg-trail transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${done / total})` }} />
      </div>
      <p role="status" className="mt-3 text-pretty text-muted-foreground tabular-nums">
        {number.format(made)} made, {number.format(failed)} with a problem{left > 0 ? `, ${number.format(left)} ${state === "stopped" ? "left out" : "waiting"}` : ""}.
        {running ? " Keep this page open." : ""}
      </p>
      <div role="alert">{message ? <p className="mt-3 text-pretty text-destructive">{message}</p> : null}</div>
      <div className="mt-5 flex flex-wrap gap-2">
        {state === "waiting" && canEdit ? (
          <>
            {running ? null : <Button size="lg" onClick={() => void run()} className="w-full sm:w-auto">Go on with {number.format(left)} {left === 1 ? "row" : "rows"}</Button>}
            <Button variant="outline" size="lg" onClick={() => void stop()} className="w-full sm:w-auto">Stop for good</Button>
          </>
        ) : null}
        {state === "waiting" ? null : (
          <>
            <a href={`/api/imports/${first.id}`} download className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}><Download aria-hidden="true" /> Download the result</a>
            <Link href="/dashboard/links" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" })}>See your links</Link>
          </>
        )}
      </div>
    </section>
  );
}
