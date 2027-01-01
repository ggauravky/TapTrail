"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { photoUrl } from "@/components/bio-parts";
import { Button, buttonVariants } from "@/components/ui/button";
import type { PhotoReply, PhotoUse } from "@/lib/bio/photo";
import { IMAGE_ACCEPT } from "@/lib/images/limits";
import { shrinkImage, ShrinkError } from "@/lib/images/shrink";
import { cn } from "cn";

/** Makes a picture smaller and stores it. The message, if there is one, is for the user. */
export async function sendPicture(file: File, use: PhotoUse): Promise<PhotoReply> {
  try {
    const data = new FormData();
    data.set("image", await shrinkImage(file), "image");
    data.set("use", use);
    return await fetch("/api/bio/photo", { method: "POST", body: data })
      .then((sent) => sent.json() as Promise<PhotoReply>)
      .catch((): PhotoReply => ({ message: "The picture could not be sent. Check your connection, then try again." }));
  } catch (problem) {
    return { message: problem instanceof ShrinkError ? problem.message : "This picture could not be opened. Try another file." };
  }
}

/** Sends a picture at once. Visitors see it only after the page is published. */
export function PictureField({ label, hint, use, picture, onChange }: { label: string; hint?: string; use: PhotoUse; picture: string | null; onChange: (picture: string | null, ratio: number | null) => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Sending takes a while. What was typed meanwhile must not be lost to an older version of the card.
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);

  const choose = async (file: File | undefined) => {
    if (!file || busy) return;
    setBusy(true);
    setError(undefined);
    const reply = await sendPicture(file, use);
    if (reply.id) latest.current(reply.id, reply.ratio ?? null);
    else setError(reply.message);
    setBusy(false);
  };

  return (
    <div>
      <p className="font-semibold">{label}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, not for the image optimiser
          <img src={`${photoUrl(picture)}?w=480`} alt="" width={64} height={64} className={cn("size-16 bg-muted object-cover", use === "photo" ? "rounded-full" : "rounded-lg")} />
        ) : null}
        <label className={cn(buttonVariants({ variant: "outline" }), "relative cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-ring/60")}>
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
          <Button variant="ghost" disabled={busy} onClick={() => onChange(null, null)}>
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
