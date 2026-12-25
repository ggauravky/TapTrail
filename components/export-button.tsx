"use client";

import { Download } from "lucide-react";
import { useState, useTransition } from "react";
import { Field } from "@/components/field";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";

const contents = {
  clicks: {
    label: "Every click",
    text: "One row for each click, with its time, source, site, country, region, device, browser and operating system. The region is approximate.",
  },
  days: {
    label: "Totals per day",
    text: "One row for each link and day, with clicks, unique visitors on that day, and bot visits. Someone who returns the next day is a new visitor, so don’t add the visitors up.",
  },
} as const;
type Rows = keyof typeof contents;

const day = (daysAgo: number) =>
  new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);

function ExportForm({ linkId, onDone }: { linkId?: string; onDone: () => void }) {
  const [rows, setRows] = useState<Rows>("clicks");
  const [from, setFrom] = useState(() => day(29));
  const [to, setTo] = useState(() => day(0));
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const download = () =>
    start(async () => {
      setError(undefined);
      try {
        const query = new URLSearchParams({ rows, from, to, ...(linkId && { link: linkId }) });
        const reply = await fetch(`/api/export?${query}`);
        const isCsv = reply.headers.get("content-type")?.startsWith("text/csv");
        if (!reply.ok || !isCsv) {
          const text = reply.headers.get("content-type")?.startsWith("text/plain") && (await reply.text());
          setError(text || "The download failed. Try again in a moment.");
          return;
        }
        const file = URL.createObjectURL(await reply.blob());
        const link = document.createElement("a");
        link.href = file;
        link.download = /filename="([^"]+)"/.exec(reply.headers.get("content-disposition") ?? "")?.[1] ?? "taptrail.csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(file), 10_000);
        toast("Download ready");
        onDone();
      } catch {
        setError("The download failed. Check your connection, then try again.");
      }
    });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        download();
      }}
      className="space-y-5"
    >
      <fieldset>
        <legend className="text-base font-semibold">What do you need?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(Object.keys(contents) as Rows[]).map((value) => (
            <label
              key={value}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input px-2 pt-[0.2em] text-center font-semibold transition-colors duration-150 hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
            >
              <input type="radio" name="rows" value={value} checked={rows === value} onChange={() => setRows(value)} className="sr-only" />
              {contents[value].label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="from" label="First day" type="date" max={to} value={from} onChange={(event) => setFrom(event.target.value)} />
        <Field name="to" label="Last day" type="date" min={from} value={to} onChange={(event) => setTo(event.target.value)} />
      </div>
      <p className="text-sm text-muted-foreground">
        {contents[rows].text} Days and times are in UTC, like the chart.
      </p>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        <Download aria-hidden="true" />
        {pending ? "Preparing…" : "Download CSV"}
      </Button>
    </form>
  );
}

/** Downloads the clicks of one link, or of all links when none is given. */
export function ExportButton({ linkId, name }: { linkId?: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Download aria-hidden="true" />
        Export
      </DialogTrigger>
      <DialogContent title="Export clicks" description={name}>
        <ExportForm linkId={linkId} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
