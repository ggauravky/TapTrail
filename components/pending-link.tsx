"use client";

import { ExternalLink, FileText, QrCode } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useBrowserCheck } from "@/components/browser-check";
import { CopyButton } from "@/components/copy-button";
import { NewLinkForm } from "@/components/new-link";
import { inlineLink } from "@/components/text-page";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { answer } from "@/lib/answer";
import { dropPending, makePending, openPending, type PendingMade } from "@/lib/landing/actions";
import type { Pending } from "@/lib/landing/pending";
import type { FormState } from "@/lib/links/actions";
import { PENDING_PAGE } from "@/lib/sign-in/paths";
import { chooseSpace, chosenSpace, PERSONAL } from "@/lib/teams/shown";
import { cn } from "cn";

type Step = { at: "making" } | { at: "made"; link: PendingMade } | { at: "form"; state: FormState } | { at: "stopped"; message: string };

const titles: Record<Step["at"], string> = {
  making: "Making your short link",
  made: "Your short link is ready",
  form: "Check your link",
  stopped: "Your link is not made yet",
};

/** The movement takes this long, and never ends before the link exists. */
const SQUEEZE_MS = 1000;
const withoutScheme = (url: string) => url.replace(/^https?:\/\//, "");

/** Asks for the link as soon as the browser check is done. */
function Maker({ requestKey, onStep }: { requestKey: string; onStep: (step: Step) => void }) {
  const check = useBrowserCheck(false);
  const form = useRef<HTMLFormElement>(null);
  const [began] = useState(() => Date.now());
  const sent = useRef(false);

  const send = useEffectEvent(async () => {
    if (sent.current || !form.current) return;
    sent.current = true;
    const data = new FormData(form.current);
    data.set("requestKey", requestKey);
    const reply = await answer(makePending(data));
    if ("made" in reply) {
      await new Promise((done) => setTimeout(done, began + SQUEEZE_MS - Date.now()));
      return onStep({ at: "made", link: reply.made });
    }
    if ("gone" in reply) return onStep({ at: "stopped", message: "This link waited for too long. Copy it, and shorten it with “New link”." });
    if ("message" in reply) return onStep({ at: "stopped", message: reply.message });
    const { refused } = reply;
    onStep(refused.errors ? { at: "form", state: refused } : { at: "stopped", message: refused.message ?? "Try again in a moment." });
  });
  useEffect(() => {
    if (!check.waiting) void send();
  }, [check.waiting]);

  return <form ref={form}>{check.widget}</form>;
}

function Made({ link, onLeave }: { link: PendingMade; onLeave: () => void }) {
  const copy = useRef<HTMLDivElement>(null);
  const [code, setCode] = useState(false);
  useEffect(() => copy.current?.querySelector("button")?.focus(), []);
  const page = `/dashboard/links/${link.id}`;
  const second = cn(buttonVariants({ variant: "outline", size: "lg" }), "px-2");
  return (
    <div>
      {link.taken ? (
        <p className="mb-4 text-center text-pretty text-muted-foreground">
          The name “{link.taken}” is taken, so your link has a random code.
        </p>
      ) : null}
      <div ref={copy}>
        <CopyButton text={link.short} label="Copy link" className="min-h-12 w-full bg-primary text-primary-foreground hover:bg-primary/90" />
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <a href={link.short} target="_blank" rel="noreferrer" className={second}>
          <ExternalLink aria-hidden="true" /> Open
        </a>
        <Button variant="outline" size="lg" aria-expanded={code} onClick={() => setCode(!code)} className="px-2">
          <QrCode aria-hidden="true" /> {code ? "Hide" : "Show"} QR code
        </Button>
        <Link href={page as never} onClick={onLeave} className={second}>
          <FileText aria-hidden="true" /> See its page
        </Link>
      </div>
      {code ? (
        // eslint-disable-next-line @next/next/no-img-element -- private, per-user SVG
        <img src={`/api/links/${link.id}/qr`} alt={`QR code that opens ${link.short}`} width={208} height={208} className="mx-auto mt-4 size-52 rounded-xl border bg-white" />
      ) : null}
      <p className="mt-3 flex flex-wrap justify-center gap-x-6">
        <Link href={`/dashboard/bio?add=${link.id}`} onClick={onLeave} className={cn(inlineLink, "inline-flex min-h-11 items-center")}>
          Add to bio page
        </Link>
        <Link href={`${page}/qr/designs` as never} onClick={onLeave} className={cn(inlineLink, "inline-flex min-h-11 items-center")}>
          Make a poster
        </Link>
      </p>
    </div>
  );
}

/**
 * The popup for a link that was pasted on the landing page. It belongs to the layout, because a
 * page is drawn again when the link is made. Opening an address makes nothing: this asks the server to.
 */
export function PendingLink({ host }: { host: string }) {
  const path = usePathname();
  const asked = `${path}?new=${useSearchParams().get("new")}` === PENDING_PAGE;
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>({ at: "making" });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!asked) return;
    window.history.replaceState(null, "", window.location.pathname);
    void answer(openPending()).then((reply) => {
      if (!("pending" in reply) || !reply.pending) return;
      setPending(reply.pending);
      setStep({ at: "making" });
      setOpen(true);
    });
  }, [asked]);

  if (!pending) return null;

  const go = (next: Step) => {
    setStep(next);
    // The link is the person's own, also when this browser shows a team.
    if (next.at !== "made" || chosenSpace() === PERSONAL) return;
    chooseSpace(PERSONAL);
    router.refresh();
  };
  const close = () => {
    setOpen(false);
    if (step.at !== "made") void answer(dropPending());
  };
  const { address, alias, key } = pending;
  const made = step.at === "made" ? step.link : null;
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent title={titles[step.at]}>
        {step.at === "making" || made ? (
          <>
            <div data-made={made ? true : undefined} className="squeeze mb-5 min-h-16 overflow-hidden rounded-xl bg-trail-tint px-4 py-3">
              <p aria-hidden={made ? true : undefined} className="squeeze-long truncate">
                {withoutScheme(address)}
              </p>
              {made ? <p className="squeeze-short text-center text-xl font-semibold wrap-anywhere">{withoutScheme(made.short)}</p> : null}
            </div>
            <p role="status" className="sr-only">
              {made ? `Your short link is ready: ${withoutScheme(made.short)}` : "Making your short link"}
            </p>
          </>
        ) : null}
        {step.at === "making" ? <Maker key={`${key}-${round}`} requestKey={key} onStep={go} /> : null}
        {made ? <Made link={made} onLeave={() => setOpen(false)} /> : null}
        {step.at === "form" ? (
          <NewLinkForm
            host={host}
            start={{ address, alias, requestKey: key, state: step.state }}
            onMade={(id, short) => {
              void answer(dropPending());
              go({ at: "made", link: { id, short } });
            }}
          />
        ) : null}
        {step.at === "stopped" ? (
          <>
            <p role="alert" className="text-pretty">
              {step.message}
            </p>
            <p className="relative mt-4 max-h-32 overflow-y-auto rounded-xl border bg-muted px-4 py-3 break-all">{address}</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Button
                size="lg"
                onClick={() => {
                  setRound(round + 1);
                  setStep({ at: "making" });
                }}
              >
                Try again
              </Button>
              <CopyButton text={address} label="Copy long link" className="border border-input hover:bg-muted" />
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
