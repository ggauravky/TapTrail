"use client";

import { Download } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { LinkItem } from "@/components/link-actions";
import { saveFile } from "@/components/studio-parts";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { picturesOf, startReader } from "@/components/use-scan-check";
import { QR_SOURCE, taggedUrl } from "@/lib/links/source";
import { presets, withKit, type Design } from "@/lib/qr/design";
import { drawQr } from "@/lib/qr/draw";
import { fetchLogo } from "@/lib/qr/logo";
import { fillWithQr } from "@/lib/qr/paint";
import type { Kit, SavedStyle } from "@/lib/qr/queries";
import { toSvg } from "@/lib/qr/svg";
import { uniqueNames, zip, type ZipFile } from "@/lib/zip";

type Look = { name: string; design: Design; logoId: string | null };
const PIXELS = 1024;

/** One QR code per chosen link, all in one file. Every code is read back before it goes in. */
export default function ZipDialog({ links, open, onClose }: { links: LinkItem[]; open: boolean; onClose: () => void }) {
  const [saved, setSaved] = useState<Look[]>([]);
  const [look, setLook] = useState("0");
  const [format, setFormat] = useState<"png" | "svg">("png");
  /** How many codes are ready, or null while nothing is being made. */
  const [ready, setReady] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  /** Set while files are being made. Closing the window stops them. */
  const work = useRef<{ stopped: boolean } | null>(null);
  const name = useId();

  useEffect(() => {
    const request = new AbortController();
    fetch("/api/qr/styles", { signal: request.signal })
      .then((reply) => (reply.ok ? (reply.json() as Promise<{ styles: SavedStyle[]; kit: Kit | null }>) : Promise.reject()))
      .then(({ styles, kit }) =>
        setSaved([
          ...(kit ? [{ name: "Brand kit", design: withKit(presets[1].design, kit.colors), logoId: kit.logoId }] : []),
          ...styles,
        ]),
      )
      // The ready-made looks work without them.
      .catch(() => undefined);
    return () => {
      request.abort();
      if (work.current) work.current.stopped = true;
    };
  }, []);

  const looks: Look[] = [...presets.map((preset) => ({ ...preset, logoId: null })), ...saved];

  const close = () => {
    if (work.current) work.current.stopped = true;
    work.current = null;
    setReady(null);
    setError(undefined);
    onClose();
  };

  const make = async () => {
    const job = { stopped: false };
    work.current = job;
    setError(undefined);
    setReady(0);
    const reader = startReader();
    try {
      const { design, logoId } = looks[Number(look)] ?? looks[0];
      const logo = logoId ? await fetchLogo(logoId) : null;
      const names = uniqueNames(links.map((link) => `taptrail-${link.code}-qr`), `.${format}`);
      const files: ZipFile[] = [];
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = PIXELS;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("No canvas");
      for (const [index, link] of links.entries()) {
        const target = taggedUrl(link.url, QR_SOURCE);
        const drawing = drawQr(target, design, logo && logo.width / logo.height);
        const texts = await reader.read(picturesOf((sheet, side) => fillWithQr(sheet, drawing, logo?.image ?? null, side)));
        if (job.stopped) return;
        if (texts.some((text) => text !== target)) {
          throw new Error(`The code for “${link.code}” could not be read back in this style. Choose another one.`, { cause: "style" });
        }
        let file: Blob | null;
        if (format === "svg") file = new Blob([toSvg(drawing, logo?.url ?? null)]);
        else {
          context.clearRect(0, 0, PIXELS, PIXELS);
          fillWithQr(context, drawing, logo?.image ?? null, PIXELS);
          file = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
        }
        if (!file) throw new Error("No picture");
        files.push({ name: names[index], bytes: new Uint8Array(await file.arrayBuffer()) });
        if (job.stopped) return;
        setReady(index + 1);
      }
      saveFile(zip(files), "taptrail-qr-codes.zip");
      toast(`${files.length} QR ${files.length === 1 ? "code" : "codes"} downloaded.`);
      close();
    } catch (problem) {
      if (job.stopped) return;
      setReady(null);
      setError(problem instanceof Error && problem.cause === "style" ? problem.message : "The file could not be made. Try again, or choose fewer links.");
    } finally {
      reader.stop();
    }
  };

  const busy = ready !== null;
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent title="Download QR codes" description={`${links.length} ${links.length === 1 ? "link" : "links"}, in one ZIP file`}>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) void make();
          }}
        >
          <div>
            <p aria-hidden="true" className="mb-2 font-semibold">
              Style
            </p>
            <Select
              label="Style"
              value={look}
              onChange={setLook}
              options={looks.map((option, index): [string, string] => [String(index), option.name])}
              className="h-12 w-full max-w-none"
            />
          </div>
          <fieldset>
            <legend className="font-semibold">Format</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["png", "svg"] as const).map((value) => (
                <label
                  key={value}
                  className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input pt-[0.2em] font-semibold transition-colors duration-150 hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
                >
                  <input type="radio" name={name} disabled={busy} checked={value === format} onChange={() => setFormat(value)} className="sr-only" />
                  {value.toUpperCase()}
                </label>
              ))}
            </div>
          </fieldset>
          <p role="status" className={error ? "min-h-6 text-destructive" : "min-h-6 text-muted-foreground"}>
            {error ?? (busy ? `${ready} of ${links.length} ready` : "Each code is checked before it goes in.")}
          </p>
          <Button type="submit" size="lg" disabled={busy} className="w-full">
            <Download aria-hidden="true" />
            {busy ? "Preparing…" : "Download ZIP"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
