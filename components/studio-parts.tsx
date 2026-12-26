"use client";

import { AlertTriangle, Check, ImagePlus, Loader2 } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { Check as Scan } from "@/components/use-scan-check";
import { type Design } from "@/lib/qr/design";
import { cornerSample, dotSample } from "@/lib/qr/draw";
import { LOGO_ACCEPT, LogoError, type Logo } from "@/lib/qr/logo";
import type { LogoInput } from "@/lib/qr/store";

/** Pieces that the code studio and the design editor share. */

export const NOT_LOADED = "Something could not be loaded. Check your connection, then try again.";

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-4 p-4 sm:p-5">
      <h2 id={id} className="text-lg font-bold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  // Half-typed text stays in the field until it is a colour.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <div className="mt-2 flex h-11 items-center rounded-lg border border-input bg-background focus-within:ring-3 focus-within:ring-ring/60">
        <input
          id={id}
          type="color"
          value={value}
          onChange={(event) => {
            setDraft(null);
            onChange(event.target.value.toLowerCase());
          }}
          className="ml-1.5 size-8 shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border [&::-webkit-color-swatch]:border-input [&::-webkit-color-swatch-wrapper]:p-0"
        />
        <input
          aria-label={`${label}, as a hex code`}
          value={draft ?? value}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => {
            const text = event.target.value;
            const hex = `#${text.replace(/^#/, "").toLowerCase()}`;
            const valid = /^#[0-9a-f]{6}$/.test(hex);
            setDraft(valid ? null : text);
            if (valid) onChange(hex);
          }}
          onBlur={() => setDraft(null)}
          className="h-full w-full min-w-0 bg-transparent px-2 pt-[0.15em] text-base tabular-nums outline-none"
        />
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-5 shrink-0 cursor-pointer accent-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
      />
      {label}
    </label>
  );
}

export function Status({ problem, scan, children }: { problem: string | null; scan: Scan; children?: React.ReactNode }) {
  const bad = problem ?? {
    checking: null,
    ok: null,
    unreadable: "This code could not be read back. Try a smaller logo or a simpler style.",
    failed: "TapTrail could not check this code. Reload the page and try again.",
  }[scan];
  return (
    <div role="status" className="min-h-16 min-w-0 flex-1 text-sm sm:text-base">
      {bad ? (
        <p className="flex gap-2 font-semibold text-destructive">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {bad}
        </p>
      ) : (
        <>
          <p className="flex items-center gap-2 font-semibold">
            {scan === "ok" ? (
              <Check aria-hidden="true" className="size-4 shrink-0 text-primary" />
            ) : (
              <Loader2 aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" />
            )}
            {scan === "ok" ? "Reads back correctly" : "Checking…"}
          </p>
          {children ? <p className="mt-1 text-muted-foreground">{children}</p> : null}
        </>
      )}
    </div>
  );
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const logoInput = (logo: Logo | null): LogoInput =>
  !logo ? null : logo.id ? { id: logo.id } : { png: logo.url.split(",")[1] };

export function useLogo() {
  const [logo, setLogo] = useState<Logo | null>(null);
  const [error, setError] = useState<string>();
  const [loading, start] = useTransition();
  /** Only the last request decides which logo is shown. */
  const request = useRef(0);
  return {
    logo,
    loading,
    error,
    load: (work: () => Promise<Logo | null>, done?: () => void) => {
      const turn = ++request.current;
      setError(undefined);
      start(async () => {
        try {
          const next = await work();
          if (turn !== request.current) return;
          setLogo(next);
          done?.();
        } catch (problem) {
          if (turn === request.current) setError(problem instanceof LogoError ? problem.message : NOT_LOADED);
        }
      });
    },
    take: (next: Logo | null) => {
      request.current++;
      setLogo(next);
    },
    /** Remembers the id a logo got when it was saved, so it is not sent again. */
    stored: (saved: Logo | null, id: string | null | undefined) => {
      if (id) setLogo((current) => (current && current === saved ? { ...current, id } : current));
    },
  };
}

export function LogoField({
  logo,
  loading,
  error,
  onFile,
  onRemove,
}: {
  logo: Logo | null;
  loading: boolean;
  error?: string;
  onFile: (file: File) => void;
  onRemove: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={file}
        type="file"
        accept={LOGO_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          if (chosen) onFile(chosen);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a small data address
          <img src={logo.url} alt="Your logo" className="size-11 rounded-lg border bg-white object-contain p-1" />
        ) : null}
        <Button variant="outline" disabled={loading} onClick={() => file.current?.click()}>
          <ImagePlus aria-hidden="true" />
          {loading ? "Opening…" : logo ? "Change logo" : "Add a logo"}
        </Button>
        {logo ? (
          <Button variant="ghost" onClick={onRemove}>
            Remove
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </>
  );
}

/** A corner mark and a few modules in the colours of a design. */
export function Thumb({ design }: { design: Design }) {
  const { color, cornerColor, background } = design;
  const body = design.gradient === "none" ? color : design.color2;
  return (
    <svg viewBox="0 0 15 9" aria-hidden="true" className="h-9 w-15 shrink-0 rounded-md border">
      <path fill={background ?? "#ffffff"} d="M0 0H15V9H0Z" />
      <path transform="translate(1 1)" fill={cornerColor ?? color} fillRule="evenodd" d={cornerSample(design.corners)} />
      <path transform="translate(9 1.5) scale(1.35)" fill={body} fillRule="evenodd" d={dotSample(design.dots)} />
    </svg>
  );
}
