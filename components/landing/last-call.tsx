import { Enter } from "@/components/landing/enter";
import { HeroCards, lastCards } from "@/components/landing/hero";
import { HeroStage, PasteBox } from "@/components/landing/hero-stage";
import { appHost } from "@/lib/links/short-url";

/** The page ends as it began: the same box, and four of its cards, which stand still here. */
export const LastCall = () => (
  <section id="start" aria-labelledby="start-title" className="landing-dots alone relative isolate bg-landing">
    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="trail-turn">
      <path d="M0 0C0 70 100 30 100 100" />
    </svg>
    <HeroStage className="hero-calm relative mx-auto max-w-[1400px] min-[1140px]:h-[42rem]">
      <div className="relative z-10 mx-auto w-[min(36rem,calc(100%-2rem))] pt-20 text-center sm:pt-28 min-[1140px]:pt-40">
        <h2 id="start-title" className="text-[clamp(2.5rem,4.6vw,4rem)] leading-[1.02] font-bold tracking-[-0.04em] text-balance">
          Where should your link go?
        </h2>
        <div className="mt-8">
          <PasteBox host={appHost()} last>
            Free. No card needed.
          </PasteBox>
        </div>
      </div>
      <HeroCards cards={lastCards} enter />
    </HeroStage>
    <Enter />
  </section>
);
