"use client";

import { Download, Palette } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useState, useTransition } from "react";
import { EditorShell } from "@/components/editor-shell";
import { Field } from "@/components/field";
import { makePoster, paintCode, posterCanvas, PosterPicture, usePoster, type Poster } from "@/components/poster-view";
import { ColorField, logoInput, LogoField, NOT_LOADED, saveFile, Section, Status, Thumb, Toggle, useLogo } from "@/components/studio-parts";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { picturesOf, useScanCheck, type PaintSquare } from "@/components/use-scan-check";
import { designSource, QR_SOURCE, taggedUrl, toSource } from "@/lib/links/source";
import { codeNotes, type LinkState } from "@/lib/links/state";
import { savePoster, type SavedPoster } from "@/lib/posters/actions";
import { ACTION_MAX, codeDesign, HEADING_MAX, templates, TEXT_MAX, type Content, type Template } from "@/lib/posters/content";
import type { Poster as StoredPoster } from "@/lib/posters/queries";
import { codeSquare, pageOf } from "@/lib/posters/scene";
import { colorProblem, NAME_MAX, presets, type Design } from "@/lib/qr/design";
import { minPrintMm } from "@/lib/qr/draw";
import { fetchLogo, pixelsOf, readLogo } from "@/lib/qr/logo";
import type { Kit, SavedStyle } from "@/lib/qr/queries";

type Props = {
  link: { id: string; code: string; url: string; state: LinkState };
  template: Template;
  saved: StoredPoster | null;
  styles: SavedStyle[];
  kit: Kit | null;
};

/** 300 dots per inch, up to a size every phone can make. */
const PRINT_DOTS = 300 / 25.4;
const MOST_PIXELS = 4000;

function pngWidth(template: Template) {
  const { width, height, unit } = pageOf(template);
  if (unit === "px") return width;
  return Math.round(width * Math.min(PRINT_DOTS, MOST_PIXELS / Math.max(width, height)));
}

async function readsBack(poster: Poster, target: string) {
  const { readQr } = await import("@/lib/qr/read");
  return picturesOf((context, side) => paintCode(context, poster, side)).every(({ pixels, width }) => readQr(pixels, width) === target);
}

/** The browser keeps pages that were left. Coming back to a template starts afresh, or from what is saved. */
export function PosterStudio(props: Props) {
  const [visit, setVisit] = useState(0);
  /** The design this visit created. The page learns its id without starting again. */
  const [own, setOwn] = useState<string | null>(null);
  useEffect(
    () => () => {
      setVisit((count) => count + 1);
      setOwn(null);
    },
    [],
  );
  const id = props.saved?.id ?? "";
  return <Studio key={`${visit} ${id === own ? "" : id}`} {...props} onCreated={setOwn} />;
}

function Studio({ link, template, saved, styles, kit, onCreated }: Props & { onCreated: (id: string) => void }) {
  const { name: templateName, sample, fields } = templates[template];
  const page = pageOf(template);
  const print = page.unit === "mm";

  const [content, setContent] = useState<Content>(saved?.content ?? sample);
  const [name, setName] = useState(saved?.name ?? templateName);
  const [nameError, setNameError] = useState<string>();
  const [separate, setSeparate] = useState(true);
  const [stored, setStored] = useState(saved && { id: saved.id, tag: saved.tag, name: saved.name, content: saved.content, logo: saved.logoId as string | null });
  const { logo, loading, error: logoError, load, take, stored: logoStored } = useLogo();
  const [format, setFormat] = useState<"pdf" | "png">(print ? "pdf" : "png");
  const [bleed, setBleed] = useState(false);
  const [error, setError] = useState<string>();
  const [saving, startSaving] = useTransition();
  const [making, startMaking] = useTransition();
  const textId = useId();
  const formatName = useId();

  const logoId = saved?.logoId;
  /** A design is not complete, and must not be saved, before its own logo is there. */
  const [waiting, setWaiting] = useState(Boolean(logoId));
  useEffect(() => {
    if (logoId) load(() => fetchLogo(logoId), () => setWaiting(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the logo it was saved with
  }, [logoId]);

  const change = (values: Partial<Content>) => {
    setError(undefined);
    setContent((current) => ({ ...current, ...values }));
  };
  const tagOf = (tag: string | null) => taggedUrl(link.url, tag ?? QR_SOURCE);
  // Before the first save the tag is a good guess. The server has the last word.
  const target = tagOf(stored ? stored.tag : separate ? designSource(name) : null);

  const shown = useDeferredValue(content);
  const shownTarget = useDeferredValue(target);
  const poster = usePoster(template, shown, shownTarget, logo);
  const paint = useCallback<PaintSquare>(
    (context, side) => {
      if (poster) paintCode(context, poster, side);
    },
    [poster],
  );
  const read = useScanCheck(paint, shownTarget);
  const scan = poster ? read : "checking";
  const small = useMemo(() => {
    if (!poster || !print) return null;
    const { side } = codeSquare(poster.scene);
    return side < minPrintMm(poster.drawing)
      ? "The code would be too small to scan in print. Choose a simpler code style, or a shorter link name."
      : null;
  }, [poster, print]);
  const problem = (content.code && colorProblem(content.code)) ?? small;
  const locked = problem !== null || scan !== "ok" || shown !== content || shownTarget !== target || waiting || loading;
  const changed =
    !stored || stored.name !== name || stored.content !== content || (stored.logo !== (logo?.url ?? null) && stored.logo !== (logo?.id ?? null));

  /** Answers with the tag of the design, or undefined when it was not saved. */
  const save = async (): Promise<string | null | undefined> => {
    if (!name.trim()) {
      setNameError("Give the design a name.");
      return undefined;
    }
    setNameError(undefined);
    const reply = await savePoster({
      name,
      content,
      logo: logoInput(logo),
      target: stored ? { id: stored.id } : { linkId: link.id, template, separate },
    }).catch((): SavedPoster => ({ ok: false, message: NOT_LOADED }));
    toast(reply.message, reply.ok ? "done" : "error");
    if (!reply.ok || !reply.id) return undefined;
    const tag = reply.tag ?? null;
    if (!stored) {
      onCreated(reply.id);
      // Reloading the page opens the saved design.
      window.history.replaceState(null, "", `${window.location.pathname}?design=${reply.id}`);
    }
    setStored({ id: reply.id, tag, name, content, logo: logo?.url ?? null });
    logoStored(logo, reply.logoId);
    return tag;
  };

  const make = async (tag: string | null): Promise<Blob | null> => {
    if (!poster) return null;
    const { letters } = poster;
    const final = makePoster(template, content, tagOf(tag), logo, letters);
    if (!(await readsBack(final, tagOf(tag)))) return null;
    if (format === "png") {
      const canvas = posterCanvas(final, pngWidth(template));
      return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    }
    const { posterPdf } = await import("@/lib/posters/pdf");
    const file = await posterPdf({
      scene: final.scene,
      drawing: final.drawing,
      logo: logo && pixelsOf(logo),
      ...letters,
      bleed,
      makeSheet: (width, height) => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("No canvas");
        return { context, width, height };
      },
    });
    return new Blob([file], { type: "application/pdf" });
  };

  const applyStyle = (code: Design | null) => change({ code });
  const kitColors = kit?.colors;
  const useKit = () => {
    if (!kitColors) return;
    const colors = () =>
      change({
        main: kitColors.color,
        accent: kitColors.color2 ?? kitColors.cornerColor ?? content.accent,
        paper: kitColors.background ?? content.paper,
        code: null,
      });
    const id = kit.logoId;
    if (id) return load(() => fetchLogo(id), colors);
    colors();
  };

  const styleButton = (key: string, label: string, design: Design, chosen: boolean, onClick: () => void) => (
    <li key={key}>
      <button
        type="button"
        aria-pressed={chosen}
        onClick={onClick}
        className="flex w-full cursor-pointer items-center gap-3 rounded-lg border p-1.5 pr-3 text-left font-semibold transition-colors duration-150 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60 aria-pressed:border-primary aria-pressed:bg-trail-tint aria-pressed:ring-1 aria-pressed:ring-primary"
      >
        <Thumb design={design} />
        <span className="min-w-0 truncate pt-[0.15em]">{label}</span>
      </button>
    </li>
  );
  const same = (design: Design) => JSON.stringify(content.code) === JSON.stringify(design);
  const ratio = page.width / page.height;

  return (
    <EditorShell
      previewHeight={13}
      preview={
        <>
          <div className="flex h-full max-w-[55%] shrink-0 items-center justify-center lg:mb-4 lg:h-[clamp(9rem,33dvh,18rem)] lg:max-w-none">
            <PosterPicture
              poster={poster}
              ratio={ratio}
              pixels={Math.round(ratio > 1 ? 1000 : 1000 * ratio)}
              label={`${templateName}: ${[content.heading, content.text, content.action].filter(Boolean).join(". ") || "no text"}`}
              className="max-h-full max-w-full rounded-sm border bg-white"
            />
          </div>
          <Status problem={problem} scan={scan}>
            {poster?.scene.cut ? "Some text does not fit and ends with “…”. Shorten it to show all of it." : templates[template].size}
          </Status>
        </>
      }
      tabs={[
        {
          id: "text",
          label: "Text",
          content: (
            <Section title="Text">
              {fields.includes("heading") ? (
                <Field
                  name="heading"
                  label="Heading"
                  value={content.heading}
                  maxLength={HEADING_MAX}
                  autoComplete="off"
                  onChange={(event) => change({ heading: event.target.value })}
                />
              ) : null}
              {fields.includes("text") ? (
                <div className="space-y-2">
                  <Label htmlFor={textId} className="text-base font-semibold">
                    Details
                  </Label>
                  <textarea
                    id={textId}
                    rows={4}
                    maxLength={TEXT_MAX}
                    value={content.text}
                    onChange={(event) => change({ text: event.target.value })}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/60"
                  />
                </div>
              ) : null}
              {fields.includes("action") ? (
                <Field
                  name="action"
                  label="Words next to the code"
                  value={content.action}
                  maxLength={ACTION_MAX}
                  autoComplete="off"
                  hint="Say what people get when they scan."
                  onChange={(event) => change({ action: event.target.value })}
                />
              ) : null}
            </Section>
          ),
        },
        {
          id: "colour",
          label: "Colour",
          content: (
            <Section title="Colour">
              {kit ? (
                <Button variant="outline" disabled={loading} onClick={useKit}>
                  <Palette aria-hidden="true" />
                  Use brand kit
                </Button>
              ) : null}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <ColorField label="Main" value={content.main} onChange={(main) => change({ main })} />
                <ColorField label="Accent" value={content.accent} onChange={(accent) => change({ accent })} />
                <ColorField label="Background" value={content.paper} onChange={(paper) => change({ paper })} />
              </div>
              <p className="text-sm text-muted-foreground">Text turns dark or light by itself, so it stays readable.</p>
            </Section>
          ),
        },
        {
          id: "logo",
          label: "Logo",
          content: (
            <Section title="Logo">
              <LogoField
                logo={logo}
                loading={loading}
                error={logoError}
                onRemove={() => {
                  take(null);
                  setWaiting(false);
                }}
                onFile={(file) => load(() => readLogo(file), () => setWaiting(false))}
              />
            </Section>
          ),
        },
        {
          id: "code",
          label: "Code",
          content: (
            <Section title="Code style">
              <ul className="grid grid-cols-1 gap-2 min-[25rem]:grid-cols-2 sm:grid-cols-3">
                {styleButton("match", "Match colours", codeDesign({ ...content, code: null }), content.code === null, () => applyStyle(null))}
                {presets.map((preset) => styleButton(preset.name, preset.name, preset.design, same(preset.design), () => applyStyle(preset.design)))}
                {styles.map((style) => styleButton(style.id, style.name, style.design, same(style.design), () => applyStyle(style.design)))}
              </ul>
            </Section>
          ),
        },
      ]}
      download={
        <form
          noValidate
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (locked || making || saving) return;
            setError(undefined);
            startMaking(async () => {
              try {
                // The file carries the tag of the design, so the design is saved first.
                const tag = changed ? await save() : stored.tag;
                if (tag === undefined) return;
                const blob = await make(tag);
                if (!blob) throw new Error("No picture");
                saveFile(blob, `taptrail-${link.code}-${toSource(name) ?? template}.${format}`);
              } catch {
                setError("The file could not be made. Try again, or choose another format.");
              }
            });
          }}
        >
          {codeNotes[link.state] ? <p className="text-muted-foreground">{codeNotes[link.state]}</p> : null}
          <Field
            name="design"
            label="Design name"
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            error={nameError}
            hint="Only you see it."
            onChange={(event) => setName(event.target.value)}
          />
          {/* As high before and after saving, so the buttons below stay where they are. */}
          <div className="flex min-h-16 items-center">
            {stored ? (
              <p className="text-sm text-muted-foreground">
                {stored.tag
                  ? "Its scans are counted separately. You can change the design later, and printed copies keep counting."
                  : "Its scans count together with the link’s other QR codes."}
              </p>
            ) : (
              <Toggle label="Count its scans separately" checked={separate} onChange={setSeparate} />
            )}
          </div>
          {print ? (
            <fieldset>
              <legend className="font-semibold">Download as</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["pdf", "png"] as const).map((value) => (
                  <label
                    key={value}
                    className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input pt-[0.2em] font-semibold transition-colors duration-150 hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
                  >
                    <input type="radio" name={formatName} checked={value === format} onChange={() => setFormat(value)} className="sr-only" />
                    {value === "pdf" ? "PDF for print" : "PNG"}
                  </label>
                ))}
              </div>
              {page.bleeds ? (
                <div className={format === "pdf" ? "mt-2" : "invisible mt-2"}>
                  <Toggle label="Add 3 mm to cut off (bleed)" checked={bleed} onChange={setBleed} />
                </div>
              ) : null}
            </fieldset>
          ) : null}
          {error ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : null}
          <div className="grid gap-2">
            <Button type="submit" size="lg" disabled={locked || making || saving}>
              <Download aria-hidden="true" />
              {making ? "Preparing…" : changed ? `Save and download ${format.toUpperCase()}` : `Download ${format.toUpperCase()}`}
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={!changed || waiting || loading || saving || making || problem !== null}
              onClick={() => startSaving(async () => void (await save()))}
            >
              {saving ? "Saving…" : changed ? "Save" : "Saved"}
            </Button>
          </div>
        </form>
      }
    />
  );
}
