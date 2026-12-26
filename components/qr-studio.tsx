"use client";

import { AlertTriangle, Check, Download, ImagePlus, Loader2, Palette, Trash2 } from "lucide-react";
import { useDeferredValue, useId, useMemo, useRef, useState, useTransition } from "react";
import { Field } from "@/components/field";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { useScanCheck, type Check as Scan } from "@/components/use-scan-check";
import type { LinkState } from "@/lib/links/state";
import { deleteStyle, saveKit, saveStyle, type LogoInput, type Saved } from "@/lib/qr/actions";
import {
  colorProblem,
  CORNERS,
  DOTS,
  GRADIENTS,
  kitOf,
  LOGO_MAX,
  LOGO_MIN,
  NAME_MAX,
  presets,
  withKit,
  type Design,
} from "@/lib/qr/design";
import { cornerSample, dotSample, drawQr, minPrintMm, type Drawing } from "@/lib/qr/draw";
import { fetchLogo, LOGO_ACCEPT, LogoError, pixelsOf, readLogo, type Logo } from "@/lib/qr/logo";
import { paintQr } from "@/lib/qr/paint";
import type { Kit, SavedStyle } from "@/lib/qr/queries";
import { toSvg } from "@/lib/qr/svg";

export type StudioLink = { id: string; code: string; url: string; target: string; state: LinkState };

const dotNames: Record<Design["dots"], string> = {
  square: "Squares",
  rounded: "Rounded",
  flowing: "Flowing",
  round: "Dots",
  bars: "Bars",
};
const cornerNames: Record<Design["corners"], string> = {
  square: "Square",
  rounded: "Rounded",
  circle: "Circle",
  leaf: "Leaf",
};
const gradientNames: Record<Design["gradient"], string> = {
  none: "One colour",
  diagonal: "Gradient, corner to corner",
  down: "Gradient, top to bottom",
  across: "Gradient, left to right",
  centre: "Gradient, from the centre",
};

const NOT_LOADED = "Something could not be loaded. Check your connection, then try again.";
const tile =
  "relative flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-input p-2 text-sm font-semibold transition-colors duration-150 hover:bg-accent has-checked:border-primary has-checked:bg-trail-tint has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/60";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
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

function Tiles<Value extends string>({
  label,
  options,
  value,
  onChange,
  sample,
  side,
  columns,
}: {
  label: string;
  options: readonly Value[];
  value: Value;
  onChange: (value: Value) => void;
  sample: (value: Value) => { d: string; name: string };
  side: number;
  columns: string;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="font-semibold">{label}</legend>
      <div className={`mt-2 grid gap-2 ${columns}`}>
        {options.map((option) => {
          const { d, name: text } = sample(option);
          return (
            <label key={option} className={tile}>
              <input
                type="radio"
                name={name}
                checked={option === value}
                onChange={() => onChange(option)}
                className="sr-only"
              />
              <svg viewBox={`0 0 ${side} ${side}`} aria-hidden="true" className="size-9 fill-current">
                <path d={d} fillRule="evenodd" />
              </svg>
              {text}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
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

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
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

/** A corner mark and a few modules in the colours of a design. */
function Thumb({ design }: { design: Design }) {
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

function Status({ problem, scan, minimum }: { problem: string | null; scan: Scan; minimum: string }) {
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
          <p className="mt-1 text-muted-foreground">Print it at least {minimum} cm wide.</p>
        </>
      )}
    </div>
  );
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const formats = {
  png: { label: "PNG", note: "For screens and documents." },
  svg: { label: "SVG", note: "For design programs. Sharp at any size." },
  pdf: { label: "PDF", note: "For print. Sharp, and exactly the width you choose. Colours are RGB." },
} as const;
const pixelSizes = [512, 1024, 2048, 4000];
const MAX_CM = 100;

function Downloads({
  drawing,
  logo,
  code,
  locked,
}: {
  drawing: Drawing;
  logo: Logo | null;
  code: string;
  locked: boolean;
}) {
  const [format, setFormat] = useState<keyof typeof formats>("png");
  const [pixels, setPixels] = useState(1024);
  const [width, setWidth] = useState("5");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const name = useId();
  const minimum = minPrintMm(drawing) / 10;

  const make = async (): Promise<Blob | null> => {
    if (format === "svg") return new Blob([toSvg(drawing, logo?.url ?? null)], { type: "image/svg+xml" });
    if (format === "pdf") {
      const { toPdf } = await import("@/lib/qr/pdf");
      const file = await toPdf(drawing, logo && pixelsOf(logo), Number(width) * 10);
      return new Blob([file], { type: "application/pdf" });
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = pixels;
    const context = canvas.getContext("2d");
    if (!context) return null;
    paintQr(context, drawing, logo?.image ?? null, pixels);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || locked) return;
        const cm = Number(width);
        if (format === "pdf" && !(cm >= minimum && cm <= MAX_CM)) {
          return setError(`Choose a width from ${minimum} to ${MAX_CM} cm. Smaller codes are hard to scan.`);
        }
        setError(undefined);
        start(async () => {
          try {
            const blob = await make();
            if (!blob) throw new Error("No picture");
            save(blob, `taptrail-${code}-qr.${format}`);
          } catch {
            setError("The file could not be made. Try again, or choose a smaller size.");
          }
        });
      }}
      className="space-y-4"
    >
      <fieldset>
        <legend className="font-semibold">Download as</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(Object.keys(formats) as (keyof typeof formats)[]).map((value) => (
            <label
              key={value}
              className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input pt-[0.2em] font-semibold transition-colors duration-150 hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
            >
              <input
                type="radio"
                name={name}
                checked={value === format}
                onChange={() => {
                  setFormat(value);
                  setError(undefined);
                }}
                className="sr-only"
              />
              {formats[value].label}
            </label>
          ))}
        </div>
        <p className="mt-2 min-h-10 text-sm text-muted-foreground">{formats[format].note}</p>
      </fieldset>
      <div className="min-h-24">
        {format === "png" ? (
          <>
            <p aria-hidden="true" className="mb-2 font-semibold">
              Size
            </p>
            <Select
              label="Size"
              value={String(pixels)}
              onChange={(value) => setPixels(Number(value))}
              options={pixelSizes.map((size): [string, string] => [String(size), `${size} × ${size} pixels`])}
              className="h-12 w-full max-w-none"
            />
          </>
        ) : format === "pdf" ? (
          <Field
            name="width"
            label="Width in cm"
            type="number"
            inputMode="decimal"
            min={minimum}
            max={MAX_CM}
            step={0.5}
            value={width}
            error={error}
            onChange={(event) => setWidth(event.target.value)}
          />
        ) : null}
      </div>
      {error && format !== "pdf" ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={locked || pending} className="w-full">
        <Download aria-hidden="true" />
        {pending ? "Preparing…" : `Download ${formats[format].label}`}
      </Button>
    </form>
  );
}

function DeleteStyle({ style, open, onClose }: { style: SavedStyle | null; open: boolean; onClose: () => void }) {
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? null : onClose())}>
      <DialogContent title="Delete this style?" description={style?.name}>
        <p>It disappears from your styles. Codes you already downloaded keep working.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="lg"
            disabled={pending}
            onClick={() =>
              start(async () => {
                if (!style) return;
                const reply = await deleteStyle(style.id).catch((): Saved => ({ ok: false, message: NOT_LOADED }));
                toast(reply.message, reply.ok ? "done" : "error");
                if (reply.ok) onClose();
              })
            }
          >
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const stateNotes: Partial<Record<LinkState, string>> = {
  off: "This link is off. The code works again once you turn the link on.",
  blocked: "TapTrail disabled this link, so its code opens nothing.",
  expired: "This link has expired, so its code opens nothing.",
  full: "This link has reached its click limit, so its code opens nothing.",
};

export function QrStudio({
  links,
  start: first,
  styles,
  kit,
}: {
  links: StudioLink[];
  /** The link to begin with. */
  start: string;
  styles: SavedStyle[];
  kit: Kit | null;
}) {
  const [linkId, setLinkId] = useState(first);
  const link = links.find(({ id }) => id === linkId) ?? links[0];
  const [design, setDesign] = useState<Design>(presets[1].design);
  const [logo, setLogo] = useState<Logo | null>(null);
  const [logoError, setLogoError] = useState<string>();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string>();
  // The style stays set while the dialog fades out, so its name does not vanish first.
  const [doomed, setDoomed] = useState<SavedStyle | null>(null);
  const [asking, setAsking] = useState(false);
  const [saving, startSaving] = useTransition();
  const [loading, startLoading] = useTransition();
  const file = useRef<HTMLInputElement>(null);
  /** Only the last click decides which logo is shown. */
  const request = useRef(0);

  const change = (values: Partial<Design>) => setDesign((current) => ({ ...current, ...values }));

  // Dragging in a colour picker stays smooth: the drawing follows when there is time.
  const shown = useDeferredValue(design);
  const shape = logo ? logo.width / logo.height : null;
  const drawing = useMemo(() => drawQr(link.target, shown, shape), [link.target, shown, shape]);
  const picture = useMemo(
    () => `data:image/svg+xml,${encodeURIComponent(toSvg(drawing, logo?.url ?? null))}`,
    [drawing, logo],
  );
  const scan = useScanCheck(drawing, logo, link.target);
  const problem = colorProblem(design);
  const locked = problem !== null || scan !== "ok" || shown !== design;

  const load = (work: () => Promise<Logo | null>, done?: () => void) => {
    const turn = ++request.current;
    setLogoError(undefined);
    startLoading(async () => {
      try {
        const next = await work();
        if (turn !== request.current) return;
        setLogo(next);
        done?.();
      } catch (error) {
        if (turn === request.current) setLogoError(error instanceof LogoError ? error.message : NOT_LOADED);
      }
    });
  };
  const apply = (next: Design, logoId: string | null | undefined, title?: string) => {
    if (title !== undefined) setName(title);
    if (logoId === undefined) return setDesign(next);
    if (logoId === null) {
      request.current++;
      setLogo(null);
      return setDesign(next);
    }
    load(
      () => fetchLogo(logoId),
      () => setDesign(next),
    );
  };

  const logoInput = (): LogoInput => (!logo ? null : logo.id ? { id: logo.id } : { png: logo.url.split(",")[1] });
  const store = (run: () => Promise<Saved>) =>
    startSaving(async () => {
      const reply = await run().catch((): Saved => ({ ok: false, message: NOT_LOADED }));
      toast(reply.message, reply.ok ? "done" : "error");
      const id = reply.logoId;
      if (id) setLogo((current) => (current && current === logo ? { ...current, id } : current));
    });

  const kitDesign = kit && withKit(design, kit.colors);
  const minimum = (minPrintMm(drawing) / 10).toLocaleString("en");

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6">
      <div className="order-2 divide-y rounded-xl border bg-card shadow-card lg:order-none">
        <Section title="Link">
          <Select
            label="Link"
            value={link.id}
            onChange={setLinkId}
            options={links.map(({ id, url }): [string, string] => [id, url.replace(/^https?:\/\//, "")])}
            className="h-12 w-full max-w-none"
          />
          {stateNotes[link.state] ? <p className="text-muted-foreground">{stateNotes[link.state]}</p> : null}
        </Section>

        <Section title="Start from">
          <ul aria-label="Ready-made styles" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {presets.map((preset) => (
              <li key={preset.name}>
                <button
                  type="button"
                  onClick={() => apply({ ...preset.design, logoSize: design.logoSize }, undefined)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-lg border p-1.5 pr-3 font-semibold transition-colors duration-150 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60"
                >
                  <Thumb design={preset.design} />
                  <span className="truncate pt-[0.15em]">{preset.name}</span>
                </button>
              </li>
            ))}
          </ul>
          {styles.length > 0 ? (
            <div>
              <h3 className="font-semibold">Your styles</h3>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {styles.map((style) => (
                  <li key={style.id} className="flex items-center rounded-lg border">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => apply(style.design, style.logoId, style.name)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg p-1.5 text-left font-semibold transition-colors duration-150 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60"
                    >
                      <Thumb design={style.design} />
                      <span className="truncate pt-[0.15em]">{style.name}</span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete style ${style.name}`}
                      onClick={() => {
                        setDoomed(style);
                        setAsking(true);
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Section>

        <Section title="Shape">
          <Tiles
            label="Dots"
            options={DOTS}
            value={design.dots}
            onChange={(dots) => change({ dots })}
            sample={(value) => ({ d: dotSample(value), name: dotNames[value] })}
            side={4}
            columns="grid-cols-3 sm:grid-cols-5"
          />
          <Tiles
            label="Corners"
            options={CORNERS}
            value={design.corners}
            onChange={(corners) => change({ corners })}
            sample={(value) => ({ d: cornerSample(value), name: cornerNames[value] })}
            side={7}
            columns="grid-cols-4 sm:grid-cols-5"
          />
        </Section>

        <Section title="Colour">
          <Select
            label="Fill"
            value={design.gradient}
            onChange={(value) => change({ gradient: value as Design["gradient"] })}
            options={GRADIENTS.map((value): [string, string] => [value, gradientNames[value]])}
            className="h-12 w-full max-w-none"
          />
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Code" value={design.color} onChange={(color) => change({ color })} />
            {design.gradient === "none" ? null : (
              <ColorField label="Second colour" value={design.color2} onChange={(color2) => change({ color2 })} />
            )}
            {design.cornerColor ? (
              <ColorField
                label="Corners"
                value={design.cornerColor}
                onChange={(cornerColor) => change({ cornerColor })}
              />
            ) : null}
            {design.background ? (
              <ColorField
                label="Background"
                value={design.background}
                onChange={(background) => change({ background })}
              />
            ) : null}
          </div>
          <div>
            <Toggle
              label="Give the corners their own colour"
              checked={design.cornerColor !== null}
              onChange={(own) => change({ cornerColor: own ? design.color : null })}
            />
            <Toggle
              label="Transparent background"
              checked={design.background === null}
              onChange={(clear) => change({ background: clear ? null : "#ffffff" })}
            />
            {design.background === null ? (
              <p className="text-sm text-muted-foreground">
                Only place it on a plain, light surface. TapTrail checks it on white.
              </p>
            ) : null}
          </div>
        </Section>

        <Section title="Logo">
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
              if (chosen) load(() => readLogo(chosen));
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
              <Button
                variant="ghost"
                onClick={() => {
                  request.current++;
                  setLogo(null);
                }}
              >
                Remove
              </Button>
            ) : null}
          </div>
          {logoError ? (
            <p role="alert" className="text-destructive">
              {logoError}
            </p>
          ) : null}
          {logo ? (
            <label className="block">
              <span className="font-semibold">Logo size</span>
              <input
                type="range"
                min={LOGO_MIN * 100}
                max={LOGO_MAX * 100}
                step={1}
                value={Math.round(design.logoSize * 100)}
                aria-valuetext={`${Math.round(design.logoSize * 100)} percent of the code`}
                onChange={(event) => change({ logoSize: Number(event.target.value) / 100 })}
                className="mt-1 block h-11 w-full max-w-80 cursor-pointer accent-primary"
              />
            </label>
          ) : (
            <p className="text-sm text-muted-foreground">
              PNG, JPG, WebP or SVG. It stays on your device until you save it with a style or your brand kit.
            </p>
          )}
        </Section>

        <Section title="Brand kit">
          <div className="flex flex-wrap items-center gap-2">
            {kit && kitDesign ? (
              <Button variant="outline" disabled={loading} onClick={() => apply(kitDesign, kit.logoId)}>
                <Palette aria-hidden="true" />
                Use brand kit
                <span aria-hidden="true" className="flex">
                  {[...new Set(Object.values(kit.colors).filter((color) => color !== null))].map((color) => (
                    <span key={color} style={{ backgroundColor: color }} className="-mr-1 size-5 rounded-full border" />
                  ))}
                </span>
              </Button>
            ) : null}
            <Button
              variant={kit ? "ghost" : "outline"}
              disabled={saving || problem !== null || (kit !== null && sameKit(kit, design, logo))}
              onClick={() => store(() => saveKit({ design, logo: logoInput() }))}
            >
              {kit ? "Replace with these colours and logo" : "Save these colours and logo as your brand kit"}
            </Button>
          </div>
        </Section>

        <Section title="Save this style">
          <form
            noValidate
            className="flex flex-col gap-3 sm:flex-row sm:items-start"
            onSubmit={(event) => {
              event.preventDefault();
              if (saving) return;
              if (!name.trim()) return setNameError("Give the style a name.");
              setNameError(undefined);
              store(() => saveStyle({ name, design, logo: logoInput() }));
            }}
          >
            <div className="flex-1">
              <Field
                name="name"
                label="Name"
                value={name}
                maxLength={NAME_MAX}
                autoComplete="off"
                error={nameError}
                hint={
                  styles.some((style) => style.name.toLowerCase() === name.trim().toLowerCase())
                    ? "Saving replaces your style with this name."
                    : "Shape, colours and logo, ready for your other links."
                }
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <Button type="submit" size="lg" disabled={saving || problem !== null} className="sm:mt-7">
              {saving ? "Saving…" : "Save style"}
            </Button>
          </form>
        </Section>
      </div>

      <div className="contents lg:sticky lg:top-20 lg:block lg:divide-y lg:rounded-xl lg:border lg:bg-card lg:shadow-card">
        <div className="sticky top-16 z-10 order-1 flex items-center gap-4 rounded-xl border bg-card p-3 shadow-card lg:static lg:block lg:border-0 lg:p-5 lg:pb-3 lg:shadow-none">
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn in the browser */}
          <img
            src={picture}
            alt={`QR code that opens ${link.url}`}
            width={240}
            height={240}
            className="aspect-square w-28 shrink-0 rounded-lg border bg-white lg:mx-auto lg:mb-4 lg:w-60"
          />
          <Status problem={problem} scan={scan} minimum={minimum} />
        </div>
        <div className="order-3 rounded-xl border bg-card p-4 shadow-card lg:rounded-t-none lg:border-x-0 lg:border-b-0 lg:p-5 lg:shadow-none">
          <Downloads drawing={drawing} logo={logo} code={link.code} locked={locked} />
        </div>
      </div>
      <DeleteStyle style={doomed} open={asking} onClose={() => setAsking(false)} />
    </div>
  );
}

const sameKit = (kit: Kit, design: Design, logo: Logo | null) =>
  JSON.stringify(Object.entries(kit.colors).sort()) === JSON.stringify(Object.entries(kitOf(design)).sort()) &&
  kit.logoId === (logo?.id ?? null) &&
  (logo === null || logo.id !== null);
