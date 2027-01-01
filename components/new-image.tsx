"use client";

import { ImageUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useBrowserCheck } from "@/components/browser-check";
import { Field } from "@/components/field";
import { AliasField, LinkOptions } from "@/components/link-fields";
import { Button } from "@/components/ui/button";
import type { ImageState } from "@/lib/images/create";
import { IMAGE_ACCEPT, TITLE_MAX } from "@/lib/images/limits";
import { shrinkImage, ShrinkError } from "@/lib/images/shrink";
import { shownSpace } from "@/lib/teams/shown";

type Picked = { name: string; blob: Blob; url: string };

const kilobytes = (size: number) =>
  size < 1_000_000 ? `${Math.max(1, Math.round(size / 1000))} KB` : `${(size / 1_000_000).toFixed(1)} MB`;

export function NewImageForm({ host, campaign }: { host: string; campaign?: string }) {
  const id = useId();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [step, setStep] = useState<"idle" | "reading" | "sending">("idle");
  const [state, setState] = useState<ImageState>({});
  const [title, setTitle] = useState("");
  const [alias, setAlias] = useState("");
  const [requestKey] = useState(() => crypto.randomUUID());
  const check = useBrowserCheck(step === "sending");
  const errors = state.errors ?? {};

  useEffect(() => {
    const url = picked?.url;
    return url ? () => URL.revokeObjectURL(url) : undefined;
  }, [picked]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setStep("reading");
    setState({});
    try {
      const blob = await shrinkImage(file);
      setPicked({ name: file.name, blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      setPicked(null);
      const known = error instanceof ShrinkError ? error.message : "This picture could not be opened. Try another file.";
      setState({ errors: { image: known } });
    }
    setStep("idle");
  };

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step !== "idle") return;
    if (!picked) {
      setState({ errors: { image: "Choose a picture." } });
      form.current?.querySelector<HTMLInputElement>("input[type=file]")?.focus();
      return;
    }
    const data = new FormData(event.currentTarget);
    data.set("image", picked.blob, "image");
    data.set("space", shownSpace());
    setStep("sending");
    check.used();
    const reply = await fetch("/api/images", { method: "POST", body: data })
      .then((answer) => answer.json() as Promise<ImageState>)
      .catch((): ImageState => ({ message: "The picture could not be sent. Check your connection, then try again." }));
    if (reply.ok && reply.id) {
      // The new page closes this window.
      router.push(`/dashboard/links/${reply.id}`);
      router.refresh();
      return;
    }
    setStep("idle");
    setState(reply);
    check.reset();
    requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus());
  };

  return (
    <form ref={form} onSubmit={(event) => void send(event)} noValidate className="space-y-5">
      <input type="hidden" name="requestKey" value={requestKey} />
      <div>
        <label
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            void choose(event.dataTransfer.files[0]);
          }}
          className="relative flex min-h-32 cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed border-input bg-background p-4 transition-colors duration-150 hover:bg-muted/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
        >
          <input
            type="file"
            accept={IMAGE_ACCEPT}
            aria-invalid={errors.image ? true : undefined}
            aria-describedby={`${id}-image`}
            // Emptied, so the same file can be chosen again.
            onChange={(event) => {
              void choose(event.target.files?.[0]);
              event.target.value = "";
            }}
            className="sr-only"
          />
          {picked ? (
            // eslint-disable-next-line @next/next/no-img-element -- a file on this device
            <img src={picked.url} alt="" className="size-24 shrink-0 rounded-lg bg-muted object-cover" />
          ) : (
            <span className="grid size-24 shrink-0 place-items-center rounded-lg bg-trail-tint">
              <ImageUp aria-hidden="true" className="size-8" />
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate font-semibold">
              {step === "reading" ? "Preparing…" : picked ? picked.name : "Choose a picture"}
            </span>
            <span className="block text-sm text-muted-foreground">
              {picked ? `${kilobytes(picked.blob.size)} after shrinking. Choose another` : "JPG, PNG or WebP"}
            </span>
          </span>
        </label>
        <p id={`${id}-image`} role={errors.image ? "alert" : undefined} className={errors.image ? "mt-2 text-destructive" : "sr-only"}>
          {errors.image}
        </p>
      </div>
      <p className="rounded-lg border-l-4 border-foreground bg-muted px-4 py-3 text-pretty">
        <strong>Anyone with the link can see this picture</strong> and save it. Do not upload anything private, or
        anything you have no right to share. The place and camera details are removed on your device.
      </p>
      <Field
        name="title"
        label="Title (optional)"
        autoComplete="off"
        maxLength={TITLE_MAX}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        error={errors.title}
        hint="Visitors see it above the picture. Screen readers read it out."
      />
      <AliasField host={host} value={alias} onChange={setAlias} error={errors.alias} />
      <LinkOptions campaign={campaign} errors={errors} />
      {check.widget}
      {state.message ? (
        <p role="alert" className="text-destructive">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={step !== "idle" || check.waiting} className="w-full">
        {step === "sending" ? "Uploading…" : check.waiting ? "Checking your browser…" : "Upload and make link"}
      </Button>
    </form>
  );
}
