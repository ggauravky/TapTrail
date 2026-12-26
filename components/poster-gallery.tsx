"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { PosterPicture, usePoster } from "@/components/poster-view";
import { NOT_LOADED } from "@/components/studio-parts";
import { toast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { designSource, QR_SOURCE, taggedUrl } from "@/lib/links/source";
import { deletePoster } from "@/lib/posters/actions";
import { TEMPLATES, templates, type Content, type Template } from "@/lib/posters/content";
import type { PosterScans } from "@/lib/posters/queries";
import { pageOf } from "@/lib/posters/scene";
import { fetchLogo, type Logo } from "@/lib/qr/logo";
import type { Saved } from "@/lib/qr/store";

const number = new Intl.NumberFormat("en");
const card =
  "group relative flex h-full flex-col rounded-xl border bg-card p-2 shadow-card transition-colors duration-150 has-[a:hover]:border-input has-[a:hover]:bg-accent has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/60";

function Picture({ template, content, target, logoId = null }: { template: Template; content: Content; target: string; logoId?: string | null }) {
  const [logo, setLogo] = useState<Logo | null>(null);
  useEffect(() => {
    if (!logoId) return;
    let current = true;
    // Without its logo the small picture is still good enough to recognise.
    fetchLogo(logoId).then((loaded) => current && setLogo(loaded), () => undefined);
    return () => {
      current = false;
    };
  }, [logoId]);
  const poster = usePoster(template, content, target, logoId ? logo : null);
  const page = pageOf(template);
  const ratio = page.width / page.height;
  return (
    <div className="flex h-44 items-center justify-center rounded-lg bg-muted p-3 sm:h-56">
      <PosterPicture
        poster={poster}
        ratio={ratio}
        pixels={Math.round(ratio > 1 ? 440 : 440 * ratio)}
        label=""
        className="max-h-full max-w-full shadow-xs"
      />
    </div>
  );
}

export function PosterGallery({ linkId, url, posters }: { linkId: string; url: string; posters: PosterScans[] }) {
  const [doomed, setDoomed] = useState<PosterScans | null>(null);
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const path = `/dashboard/links/${linkId}/qr/designs`;

  return (
    <div className="space-y-8">
      {posters.length > 0 ? (
        <section aria-labelledby="yours">
          <h2 id="yours" className="text-xl font-bold tracking-tight">
            Your designs
          </h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {posters.map((poster) => (
              <li key={poster.id} className={card}>
                <Picture
                  template={poster.template}
                  content={poster.content}
                  target={taggedUrl(url, poster.tag ?? QR_SOURCE)}
                  logoId={poster.logoId}
                />
                <div className="flex flex-1 items-start gap-1 pt-2 pl-1">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`${path}/${poster.template}?design=${poster.id}` as never}
                      className="block truncate font-semibold outline-none after:absolute after:inset-0"
                    >
                      {poster.name}
                    </Link>
                    <p className="truncate text-sm text-muted-foreground">{templates[poster.template].name}</p>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {poster.scans === null
                        ? "Not counted apart"
                        : `${number.format(poster.scans)} ${poster.scans === 1 ? "scan" : "scans"} in 90 days`}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="relative z-10 shrink-0"
                    aria-label={`Delete design ${poster.name}`}
                    onClick={() => {
                      setDoomed(poster);
                      setAsking(true);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="ready">
        <h2 id="ready" className="text-xl font-bold tracking-tight">
          Start a new design
        </h2>
        <p className="mt-1 text-muted-foreground">Pick one, then change its text, colours and logo.</p>
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {TEMPLATES.map((template) => {
            const { name, size, sample } = templates[template];
            return (
              <li key={template} className={card}>
                <Picture template={template} content={sample} target={taggedUrl(url, designSource(name))} />
                <div className="px-1 pt-2 pb-1">
                  <Link href={`${path}/${template}` as never} className="font-semibold outline-none after:absolute after:inset-0">
                    {name}
                  </Link>
                  <p className="text-sm text-muted-foreground">{size}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <Dialog open={asking} onOpenChange={(next) => (next || pending ? undefined : setAsking(false))}>
        <DialogContent title="Delete this design?" description={doomed?.name}>
          <p>It disappears from your designs. Copies you already printed or shared keep working, and their scans still count for the link.</p>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button variant="outline" size="lg" disabled={pending} onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="lg"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  if (!doomed) return;
                  const reply = await deletePoster(doomed.id).catch((): Saved => ({ ok: false, message: NOT_LOADED }));
                  toast(reply.message, reply.ok ? "done" : "error");
                  if (reply.ok) setAsking(false);
                })
              }
            >
              {pending ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
