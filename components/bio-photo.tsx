"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "@/components/toaster";
import { Button, buttonVariants } from "@/components/ui/button";
import { answer } from "@/lib/answer";
import { removePhoto } from "@/lib/bio/actions";
import type { PhotoReply } from "@/lib/bio/photo";
import { IMAGE_ACCEPT } from "@/lib/images/limits";
import { shrinkImage, ShrinkError } from "@/lib/images/shrink";
import { cn } from "cn";

/** Saved at once, without the button for the other changes. */
export function PhotoField({ photo, onChange }: { photo: string | null; onChange: (photo: string | null) => void }) {
  const id = useId();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const choose = async (file: File | undefined) => {
    if (!file || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const data = new FormData();
      data.set("image", await shrinkImage(file), "image");
      const reply = await fetch("/api/bio/photo", { method: "POST", body: data })
        .then((sent) => sent.json() as Promise<PhotoReply>)
        .catch((): PhotoReply => ({ message: "The picture could not be sent. Check your connection, then try again." }));
      if (reply.id) {
        onChange(reply.id);
        toast("Photo saved.");
        router.refresh();
      } else setError(reply.message);
    } catch (problem) {
      setError(problem instanceof ShrinkError ? problem.message : "This picture could not be opened. Try another file.");
    }
    setBusy(false);
  };
  const remove = async () => {
    setBusy(true);
    const reply = await answer(removePhoto());
    toast(reply.message, reply.ok ? "done" : "error");
    if (reply.ok) onChange(null);
    setBusy(false);
  };

  return (
    <div>
      <p className="font-semibold">Photo</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, not for the image optimiser
          <img src={`/api/bio/photo/${photo}`} alt="Your photo" width={72} height={72} className="size-18 rounded-full bg-muted object-cover" />
        ) : null}
        <label className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-ring/60")}>
          <input
            type="file"
            accept={IMAGE_ACCEPT}
            disabled={busy}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-note`}
            onChange={(event) => {
              void choose(event.target.files?.[0]);
              // Emptied, so the same file can be chosen again.
              event.target.value = "";
            }}
            className="sr-only"
          />
          <ImageUp aria-hidden="true" />
          {busy ? "Saving…" : photo ? "Change photo" : "Upload a photo"}
        </label>
        {photo ? (
          <Button variant="ghost" disabled={busy} onClick={() => void remove()}>
            <Trash2 aria-hidden="true" />
            Remove photo
          </Button>
        ) : null}
      </div>
      <p id={`${id}-note`} role={error ? "alert" : undefined} className={cn("mt-2 text-sm", error ? "text-destructive" : "text-muted-foreground")}>
        {error ?? "Cut to a square and saved at once. Place and camera details are removed on your device."}
      </p>
    </div>
  );
}
