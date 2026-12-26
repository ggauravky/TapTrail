"use client";

import { Download, Palette, Trash2 } from "lucide-react";
import { useCallback, useDeferredValue, useId, useMemo, useState, useTransition } from "react";
import { EditorShell } from "@/components/editor-shell";
import { Field } from "@/components/field";
import { ColorField, logoInput, LogoField, NOT_LOADED, saveFile, Section, Status, Thumb, Toggle, useLogo } from "@/components/studio-parts";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { useScanCheck, type PaintSquare } from "@/components/use-scan-check";
import { codeNotes, type LinkState } from "@/lib/links/state";
import { deleteStyle, saveKit, saveStyle } from "@/lib/qr/actions";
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
import { fetchLogo, pixelsOf, readLogo, type Logo } from "@/lib/qr/logo";
import { fillWithQr } from "@/lib/qr/paint";
import type { Kit, SavedStyle } from "@/lib/qr/queries";
import type { Saved } from "@/lib/qr/store";
import { toSvg } from "@/lib/qr/svg";

/** `target` is what the code says: the short link with the tag that counts scans. */
export type StudioLink = { code: string; url: string; target: string; state: LinkState };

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

const tile =
  "relative flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-input p-2 text-sm font-semibold transition-colors duration-150 hover:bg-accent has-checked:border-primary has-checked:bg-trail-tint has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/60";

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
    fillWithQr(context, drawing, logo?.image ?? null, pixels);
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
            saveFile(blob, `taptrail-${code}-qr.${format}`);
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

export function QrStudio({ link, styles, kit }: { link: StudioLink; styles: SavedStyle[]; kit: Kit | null }) {
  const [design, setDesign] = useState<Design>(presets[1].design);
  const { logo, loading, error: logoError, load, take: takeLogo, stored: logoStored } = useLogo();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string>();
  // The style stays set while the dialog fades out, so its name does not vanish first.
  const [doomed, setDoomed] = useState<SavedStyle | null>(null);
  const [asking, setAsking] = useState(false);
  const [saving, startSaving] = useTransition();

  const change = (values: Partial<Design>) => setDesign((current) => ({ ...current, ...values }));

  // Dragging in a colour picker stays smooth: the drawing follows when there is time.
  const shown = useDeferredValue(design);
  const shape = logo ? logo.width / logo.height : null;
  const drawing = useMemo(() => drawQr(link.target, shown, shape), [link.target, shown, shape]);
  const picture = useMemo(
    () => `data:image/svg+xml,${encodeURIComponent(toSvg(drawing, logo?.url ?? null))}`,
    [drawing, logo],
  );
  const paint = useCallback<PaintSquare>(
    (context, side) => fillWithQr(context, drawing, logo?.image ?? null, side),
    [drawing, logo],
  );
  const scan = useScanCheck(paint, link.target);
  const problem = colorProblem(design);
  const locked = problem !== null || scan !== "ok" || shown !== design;

  const apply = (next: Design, logoId: string | null | undefined, title?: string) => {
    if (title !== undefined) setName(title);
    if (logoId === undefined) return setDesign(next);
    if (logoId === null) {
      takeLogo(null);
      return setDesign(next);
    }
    load(
      () => fetchLogo(logoId),
      () => setDesign(next),
    );
  };

  const store = (run: () => Promise<Saved>) =>
    startSaving(async () => {
      const reply = await run().catch((): Saved => ({ ok: false, message: NOT_LOADED }));
      toast(reply.message, reply.ok ? "done" : "error");
      logoStored(logo, reply.logoId);
    });

  const kitDesign = kit && withKit(design, kit.colors);
  const minimum = (minPrintMm(drawing) / 10).toLocaleString("en");

  return (
    <>
      <EditorShell
        previewHeight={8.75}
        preview={
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- drawn in the browser */}
            <img
              src={picture}
              alt={`QR code that opens ${link.url}`}
              width={240}
              height={240}
              className="aspect-square h-full w-auto shrink-0 rounded-lg border bg-white lg:mx-auto lg:mb-4 lg:h-auto lg:w-[clamp(9rem,30dvh,15rem)]"
            />
            <Status problem={problem} scan={scan}>
              Print it at least {minimum} cm wide.
            </Status>
          </>
        }
        tabs={[
          {
            id: "style",
            label: "Style",
            content: (
              <>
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
              </>
            ),
          },
          {
            id: "colour",
            label: "Colour",
            content: (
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
            ),
          },
          {
            id: "logo",
            label: "Logo",
            content: (
              <Section title="Logo">
                <LogoField logo={logo} loading={loading} error={logoError} onRemove={() => takeLogo(null)} onFile={(chosen) => load(() => readLogo(chosen))} />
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
            ),
          },
          {
            id: "save",
            label: "Save",
            content: (
              <>
                <Section title="Save this style">
                  <form
                    noValidate
                    className="flex flex-col gap-3 sm:flex-row sm:items-start"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (saving) return;
                      if (!name.trim()) return setNameError("Give the style a name.");
                      setNameError(undefined);
                      store(() => saveStyle({ name, design, logo: logoInput(logo) }));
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
                <Section title="Brand kit">
                  <p className="text-sm text-muted-foreground">One set of colours and one logo, ready with one click for every link.</p>
                    <Button
                      variant="outline"
                      className="h-auto min-h-11 whitespace-normal py-2"
                      disabled={saving || problem !== null || (kit !== null && sameKit(kit, design, logo))}
                      onClick={() => store(() => saveKit({ design, logo: logoInput(logo) }))}
                    >
                      {kit ? "Replace with these colours and logo" : "Save these colours and logo as your brand kit"}
                    </Button>
                </Section>
              </>
            ),
          },
        ]}
        download={
          <>
            {codeNotes[link.state] ? <p className="mb-4 text-muted-foreground">{codeNotes[link.state]}</p> : null}
            <Downloads drawing={drawing} logo={logo} code={link.code} locked={locked} />
          </>
        }
      />
      <DeleteStyle style={doomed} open={asking} onClose={() => setAsking(false)} />
    </>
  );
}

const sameKit = (kit: Kit, design: Design, logo: Logo | null) =>
  JSON.stringify(Object.entries(kit.colors).sort()) === JSON.stringify(Object.entries(kitOf(design)).sort()) &&
  kit.logoId === (logo?.id ?? null) &&
  (logo === null || logo.id !== null);
