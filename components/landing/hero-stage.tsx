"use client";

import { Pause, Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, use, useActionState, useEffect, useRef, useState } from "react";
import { LAST_PASTE_ID, PASTE_ID } from "@/components/landing/shorten-button";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/answer";
import { keepLink, keepLinkPlain } from "@/lib/landing/actions";
import { suggestName } from "@/lib/landing/suggest-name";
import { checkAddress } from "@/lib/links/address";
import { checkAlias } from "@/lib/links/name-rules";
import { cn } from "cn";

/** `size` is without the margin: the white card around the code is its margin. */
export type Code = { size: number; d: string; label: string };
type Stage = {
  code: Code | null;
  still: boolean;
  paused: boolean;
  leaving: boolean;
  setPaused: (paused: boolean) => void;
  show: (address: string | null) => void;
  setLeaving: (leaving: boolean) => void;
};

const StageContext = createContext<Stage | null>(null);
function useStage(): Stage {
  const stage = use(StageContext);
  if (!stage) throw new Error("This part belongs inside HeroStage.");
  return stage;
}

const quiet = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Denser codes turn into grey noise at the size of a card. */
const CODE_MAX = 200;

/**
 * Knows what the parts of the hero share: the code of the pasted address, and whether things
 * may move. The cards come from the server and fly in with CSS, so they need none of this.
 */
export function HeroStage({ className, children }: { className?: string; children: React.ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<{ address: string; code: Code } | null>(null);
  const [paused, setPaused] = useState(false);
  const [away, setAway] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let onScreen = true;
    const update = () => setAway(!onScreen || document.hidden);
    const watch = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    });
    if (stage.current) watch.observe(stage.current);
    document.addEventListener("visibilitychange", update);
    return () => {
      watch.disconnect();
      document.removeEventListener("visibilitychange", update);
      // The router keeps the page for the back button, and its cards must be there again.
      setLeaving(false);
    };
  }, []);

  useEffect(() => {
    if (!address) return;
    let current = true;
    const wait = setTimeout(async () => {
      try {
        const { drawQr, MARGIN } = await import("@/lib/qr/draw");
        const { PLAIN } = await import("@/lib/qr/design");
        const { origin, host } = new URL(address);
        const { size, shapes } = drawQr(address.length > CODE_MAX ? origin : address, PLAIN);
        if (current) setDrawn({ address, code: { size: size - 2 * MARGIN, d: shapes.map(({ d }) => d).join(""), label: host.replace(/^www\./, "") } });
      } catch {
        // Only a picture. The sample stays.
      }
    }, 200);
    return () => {
      current = false;
      clearTimeout(wait);
    };
  }, [address]);

  const still = paused || away;
  return (
    <StageContext
      value={{
        code: address && drawn?.address === address ? drawn.code : null,
        still,
        paused,
        leaving,
        setPaused,
        show: setAddress,
        setLeaving,
      }}
    >
      <div
        ref={stage}
        data-still={still || undefined}
        data-near={address ? true : undefined}
        data-leaving={leaving || undefined}
        className={cn("hero-stage", className)}
      >
        {children}
      </div>
    </StageContext>
  );
}

/** Screen readers hear all words once, from the heading itself. */
export function HeroWord({ words }: { words: readonly string[] }) {
  const { still } = useStage();
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (still) return;
    const timer = setInterval(() => {
      if (!quiet()) setTurn((now) => now + 1);
    }, 2200);
    return () => clearInterval(timer);
  }, [still]);

  return (
    <span aria-hidden="true" className="hero-word">
      {/* All words lie in the box without width, except the one that shows. So its width can move from one to the next. */}
      {words.map((word, index) => (
        <span key={word} data-word={word} data-on={index === turn % words.length || undefined} className="hero-word-size" />
      ))}
      <span className="absolute inset-0 grid grid-cols-[100%] place-items-center overflow-clip rounded-[inherit] *:col-start-1 *:row-start-1">
        {turn > 0 ? (
          <span key={`out-${turn}`} className="hero-word-out">
            {words[(turn - 1) % words.length]}
          </span>
        ) : null}
        <span key={`in-${turn}`} className={turn > 0 ? "hero-word-in" : undefined}>
          {words[turn % words.length]}
        </span>
      </span>
    </span>
  );
}

export function HeroCode({ sample, className, label = false }: { sample: Code; className?: string; label?: boolean }) {
  const { code } = useStage();
  const { size, d, label: text } = code ?? sample;
  return (
    <>
      <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={cn("block w-full fill-current", className)}>
        <path d={d} fillRule="evenodd" />
      </svg>
      {label ? <span className="mt-1 block truncate text-center font-semibold">{text}</span> : null}
    </>
  );
}

export function HeroPause({ className }: { className?: string }) {
  const { paused, setPaused } = useStage();
  const Icon = paused ? Play : Pause;
  return (
    <Button
      variant="ghost"
      className={cn("min-h-11 text-muted-foreground motion-reduce:hidden [@media(scripting:none)]:hidden", className)}
      onClick={() => setPaused(!paused)}
    >
      <Icon aria-hidden="true" />
      {paused ? "Play motion" : "Pause motion"}
    </Button>
  );
}

const field =
  "flex items-center gap-2 border border-input bg-card p-1.5 transition-[border-color,box-shadow] duration-150 has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/40";

type Problem = { address?: string; name?: string; message?: string };

/** From here the address travels in a cookie, see lib/landing/pending.ts. */
export function PasteBox({ host, last = false, children }: { host: string; /** The second box of the page needs names of its own. */ last?: boolean; children: React.ReactNode }) {
  const id = last ? LAST_PASTE_ID : PASTE_ID;
  const { leaving, show, setLeaving } = useStage();
  const router = useRouter();
  const [plain, sendPlain] = useActionState(keepLinkPlain, {});
  const [problem, setProblem] = useState<Problem>({ ...plain.errors, message: plain.message });
  const [address, setAddress] = useState<string | null>(null);
  /** Null while the name follows the address. */
  const [typed, setTyped] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const nameBox = useRef<HTMLInputElement>(null);
  const name = typed ?? (address ? suggestName(address) : "");
  const check = () => checkAddress(box.current?.value ?? "", [location.hostname]);
  const checkName = (value: string) => {
    const checked = value.trim() ? checkAlias(value) : null;
    return checked && !checked.ok ? checked.error : undefined;
  };

  const fail = (found: Problem) => {
    setLeaving(false);
    setProblem(found);
    (found.name && !found.address ? nameBox : box).current?.focus();
  };

  async function shorten(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (leaving) return;
    const data = new FormData(event.currentTarget);
    const checked = check();
    const badName = typed === null ? undefined : checkName(typed);
    if (!checked.ok || badName) return fail({ address: checked.ok ? undefined : checked.error, name: badName });
    setProblem({});
    setLeaving(true);
    // The cards get the time they need, and a slow answer holds them in the box.
    const [kept] = await Promise.all([answer(keepLink(data)), new Promise((done) => setTimeout(done, quiet() ? 0 : 430))]);
    if ("to" in kept && kept.to) return router.push(kept.to as never);
    fail({ ...("errors" in kept ? kept.errors : undefined), message: kept.message });
  }

  const error = problem.address ?? problem.name ?? problem.message;
  return (
    // Without scripts the form is sent as it is, by POST, so the address never gets into a URL.
    <form action={sendPlain} noValidate onSubmit={shorten}>
      <div className={cn(field, "rounded-full shadow-lift", problem.address && "border-destructive")}>
        <input
          ref={box}
          id={id}
          data-paste=""
          name="address"
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Paste a long link"
          aria-label="Long link"
          aria-invalid={problem.address ? true : undefined}
          aria-describedby={`${id}-note`}
          onChange={() => {
            setProblem((now) => ({ name: now.name }));
            const checked = check();
            setAddress(checked.ok ? checked.value : null);
            show(checked.ok ? checked.value : null);
          }}
          className="h-12.5 min-w-0 flex-1 bg-transparent pr-2 pl-4 text-[1.0625rem] outline-none placeholder:text-muted-foreground sm:pl-5"
        />
        <Button
          type="submit"
          aria-disabled={leaving}
          className="h-12.5 bg-trail px-5 text-base font-semibold text-background hover:bg-trail/90 sm:h-12.5 sm:px-6"
        >
          Shorten
        </Button>
      </div>
      {address || typed ? (
        <div className={cn(field, "hero-name mt-2 rounded-2xl pl-4 text-left sm:pl-5", problem.name && "border-destructive")}>
          <input type="hidden" name="own" value={typed === null ? "0" : "1"} />
          <label htmlFor={`${id}-name`} className="shrink-0 font-semibold">
            Name
          </label>
          <span className="min-w-0 truncate text-muted-foreground max-[23rem]:hidden">{host}/</span>
          <input
            ref={nameBox}
            id={`${id}-name`}
            name="name"
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={50}
            placeholder="random code"
            value={name}
            aria-invalid={problem.name ? true : undefined}
            aria-describedby={`${id}-note`}
            onChange={(event) => {
              setTyped(event.target.value);
              setProblem((now) => ({ address: now.address, name: checkName(event.target.value) }));
            }}
            className="-ml-1.5 h-11 min-w-24 max-[23rem]:ml-0 flex-1 bg-transparent pr-3 text-[1.0625rem] font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground"
          />
        </div>
      ) : null}
      <p id={`${id}-note`} aria-live="polite" className={cn("mt-3", error ? "py-2.5 font-medium text-pretty text-destructive" : "min-h-11 leading-11 text-muted-foreground")}>
        {error ?? children}
      </p>
    </form>
  );
}
