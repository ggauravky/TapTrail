"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { photoUrl } from "@/components/bio-parts";
import { Button, buttonVariants } from "@/components/ui/button";
import type { PhotoReply, PhotoUse } from "@/lib/bio/photo";
import { IMAGE_ACCEPT } from "@/lib/images/limits";
import { shrinkImage, ShrinkError } from "@/lib/images/shrink";
import { cn } from "cn";

/** Sends a picture at once. Visitors see it only after the page is published. */
export function PictureField({ label, hint, use, picture, onChange }: { label: string; hint?: string; use: PhotoUse; picture: string | null; onChange: (picture: string | null) => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const choose = async (file: File | undefined) => {
    if (!file || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const data = new FormData();
      data.set("image", await shrinkImage(file), "image");
      data.set("use", use);
      const reply = await fetch("/api/bio/photo", { method: "POST", body: data })
        .then((sent) => sent.json() as Promise<PhotoReply>)
        .catch((): PhotoReply => ({ message: "The picture could not be sent. Check your connection, then try again." }));
      if (reply.id) onChange(reply.id);
      else setError(reply.message);
    } catch (problem) {
      setError(problem instanceof ShrinkError ? problem.message : "This picture could not be opened. Try another file.");
    }
    setBusy(false);
  };

  return (
    <div>
      <p className="font-semibold">{label}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, not for the image optimiser
          <img src={photoUrl(picture)} alt="" width={64} height={64} className={cn("size-16 bg-muted object-cover", use === "photo" ? "rounded-full" : "rounded-lg")} />
        ) : null}
        <label className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-ring/60")}>
          <input
            type="file"
            accept={IMAGE_ACCEPT}
            disabled={busy}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-hint`}
            onChange={(event) => {
              void choose(event.target.files?.[0]);
              event.target.value = "";
            }}
            className="sr-only"
          />
          <ImageUp aria-hidden="true" />
          {busy ? "Sending…" : picture ? "Change" : "Choose a picture"}
        </label>
        {picture ? (
          <Button variant="ghost" disabled={busy} onClick={() => onChange(null)}>
            <Trash2 aria-hidden="true" />
            Remove
          </Button>
        ) : null}
      </div>
      <p id={`${id}-hint`} role={error ? "alert" : undefined} className={cn("mt-2 text-sm text-pretty", error ? "text-destructive" : "text-muted-foreground")}>
        {error ?? hint ?? "JPG, PNG or WebP. Its place and camera details are removed."}
      </p>
    </div>
  );
}
