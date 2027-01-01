"use client";

import { Download, FileUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { CampaignField } from "@/components/campaign-field";
import { panel } from "@/components/panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { checkRows, startImport } from "@/lib/imports/actions";
import { FILE_BYTES_MAX, ROWS_MAX } from "@/lib/imports/limits";
import { parseFile, type FileRow } from "@/lib/imports/parse";
import { shownSpace } from "@/lib/teams/shown";
import { cn } from "cn";

const LOST = "TapTrail did not answer. Check your connection, then try again.";
const number = new Intl.NumberFormat("en");
const rowsWord = (count: number) => `${number.format(count)} ${count === 1 ? "row" : "rows"}`;
const linksWord = (count: number) => `${number.format(count)} ${count === 1 ? "link" : "links"}`;
const time = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

type Checked = { name: string; rows: FileRow[]; ignored: string[]; problems: Map<number, string>; space: string; /** One upload, however often its button is pressed. */ key: string };
const SHOWN = 50;

function Preview({ file, onlyProblems }: { file: Checked; onlyProblems: boolean }) {
  const [all, setAll] = useState(false);
  const rows = onlyProblems ? file.rows.filter(({ line }) => file.problems.has(line)) : file.rows;
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <>
      <ol className={cn(panel, "divide-y")}>
        {shown.map((row) => {
          const problem = file.problems.get(row.line);
          const details = [
            row.tags.length > 0 && `Tags: ${row.tags.join(", ")}`,
            /^\d{4}-.*Z$/.test(row.expires) && `Ends ${time.format(new Date(row.expires))}`,
            row.limit && `Up to ${row.limit} clicks`,
          ].filter((detail) => detail !== false && detail !== "");
          return (
            <li key={row.line} className="grid gap-x-4 px-4 py-3 sm:grid-cols-[4.5rem_1fr] sm:px-5">
              <span className="text-sm text-muted-foreground tabular-nums sm:pt-0.5">Row {row.line}</span>
              <div className="min-w-0">
                <p className="truncate font-semibold" title={row.destination}>{row.destination || "No address"}</p>
                <p className="text-sm break-words text-muted-foreground">
                  {row.name ? `Name: ${row.name}` : "Random name"}
                  {details.map((detail) => <span key={detail as string}>, {(detail as string).replace(/^./, (first) => first.toLowerCase())}</span>)}
                </p>
                {problem ? <p className="mt-1 text-sm font-semibold text-destructive">{problem}</p> : null}
              </div>
            </li>
          );
        })}
      </ol>
      {rows.length > shown.length ? <Button variant="outline" className="mt-3" onClick={() => setAll(true)}>Show all {rowsWord(rows.length)}</Button> : null}
    </>
  );
}

export function ImportFile() {
  const router = useRouter();
  const [file, setFile] = useState<Checked | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [over, setOver] = useState(false);
  const [checking, check] = useTransition();
  const [starting, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (file) title.current?.focus();
  }, [file]);

  const open = (chosen: File | undefined) => {
    if (input.current) input.current.value = ""; // So the same file can be chosen again after a change.
    if (!chosen) return;
    setMessage(null);
    if (chosen.size > FILE_BYTES_MAX) return setMessage(`This file is larger than ${FILE_BYTES_MAX / 1024} KB. Split it into smaller ones.`);
    check(async () => {
      const space = shownSpace();
      try {
        const parsed = parseFile(new Uint8Array(await chosen.arrayBuffer()));
        if ("problem" in parsed) return setMessage(parsed.problem);
        const reply = await checkRows(parsed.rows, space);
        if ("message" in reply) return setMessage(reply.message);
        setOnlyProblems(false);
        setFile({ ...parsed, name: chosen.name, space, problems: new Map(reply.problems), key: crypto.randomUUID() });
      } catch {
        setMessage(LOST);
      }
    });
  };

  if (!file) {
    return (
      <div className="space-y-4">
        <label
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            if (!checking) open(event.dataTransfer.files[0]);
          }}
          className={cn(
            "relative flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed bg-card px-5 py-12 text-center transition-colors hover:border-trail has-focus-visible:ring-3 has-focus-visible:ring-ring/60 sm:py-16",
            over && "border-trail bg-trail-tint",
            checking && "pointer-events-none opacity-60",
          )}
        >
          <FileUp aria-hidden="true" className="size-8 text-trail" />
          <span className="mt-4 text-xl font-semibold">{checking ? "Checking every row…" : "Choose a CSV file"}</span>
          <span id="file-hint" className="mt-1 text-pretty text-muted-foreground">Or drop it here. Up to {ROWS_MAX} rows. Nothing is made before you have seen the check.</span>
          <input ref={input} type="file" accept=".csv,.tsv,.txt,text/csv" disabled={checking} aria-describedby="file-hint" onChange={(event) => open(event.target.files?.[0])} className="sr-only" />
        </label>
        <div role="alert">{message ? <p className="text-pretty text-destructive">{message}</p> : null}</div>
        <a href="/taptrail-links.csv" download className={buttonVariants({ variant: "outline" })}><Download aria-hidden="true" /> Download the template</a>
      </div>
    );
  }

  const good = file.rows.length - file.problems.size;
  return (
    <form
      action={(data) =>
        start(async () => {
          setMessage(null);
          try {
            const campaignId = data.get("campaignId");
            const reply = await startImport({ requestKey: file.key, fileName: file.name, campaignId: typeof campaignId === "string" && campaignId ? campaignId : null, rows: file.rows }, file.space);
            if ("message" in reply) return setMessage(reply.message);
            router.push(`/dashboard/links/import/${reply.id}?go=1`);
          } catch {
            setMessage(LOST);
          }
        })
      }
      className="space-y-6"
    >
      <div>
        <h2 ref={title} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-balance outline-none">
          {good === 0 ? "No row works yet" : file.problems.size === 0 ? `All ${rowsWord(good)} look good` : `${rowsWord(good)} look good, ${number.format(file.problems.size)} ${file.problems.size === 1 ? "has" : "have"} a problem`}
        </h2>
        <p className="mt-1 text-pretty break-words text-muted-foreground">
          From {file.name}. {file.problems.size > 0 ? "Rows with a problem are left out. To add them, correct the file and choose it again. " : ""}
          {file.rows.some(({ expires }) => expires) ? `Times are in your time zone, ${Intl.DateTimeFormat().resolvedOptions().timeZone}. ` : ""}
          {file.ignored.length > 0 ? `TapTrail does not use these columns: ${file.ignored.slice(0, 8).join(", ")}.` : ""}
        </p>
      </div>
      {good > 0 ? <CampaignField initial="" /> : null}
      <div role="alert">{message ? <p className="text-destructive">{message}</p> : null}</div>
      <div className="flex flex-wrap gap-2">
        {good > 0 ? <Button type="submit" size="lg" disabled={starting} className="w-full sm:w-auto">{starting ? "Starting…" : `Make ${linksWord(good)}`}</Button> : null}
        <Button type="button" variant="outline" size="lg" disabled={starting} onClick={() => setFile(null)} className="w-full sm:w-auto">Choose another file</Button>
      </div>
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xl font-semibold">Rows</h3>
          {file.problems.size > 0 && good > 0 ? (
            <Button type="button" variant="outline" aria-pressed={onlyProblems} onClick={() => setOnlyProblems(!onlyProblems)}>{onlyProblems ? "Show every row" : "Show only problems"}</Button>
          ) : null}
        </div>
        <Preview key={String(onlyProblems)} file={file} onlyProblems={onlyProblems} />
      </section>
    </form>
  );
}
