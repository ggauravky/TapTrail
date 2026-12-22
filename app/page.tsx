import { Show } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { TrailProfile } from "@/components/trail-profile";
import { buttonVariants } from "@/components/ui/button";

const cta = buttonVariants({ className: "h-12 px-6 text-base" });

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex flex-1 flex-col justify-between">
        <section className="mx-auto w-full max-w-6xl px-5 pt-14 pb-16 sm:px-8 sm:pt-24 sm:pb-10">
          <h1 className="max-w-[16ch] text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-7xl">
            Every short link leaves a trail
          </h1>
          <p className="mt-6 max-w-[52ch] text-lg leading-relaxed text-muted-foreground">
            TapTrail shortens your links and shows how people reached them, without
            storing anyone&rsquo;s IP address.
          </p>
          <div className="mt-8 min-h-12">
            <Suspense>
              <Show when="signed-out">
                <Link href="/sign-in" className={cta}>
                  Sign in to shorten a link
                </Link>
              </Show>
              <Show when="signed-in">
                <Link href="/dashboard" className={cta}>
                  Open your links
                </Link>
              </Show>
            </Suspense>
          </div>
        </section>
        <TrailProfile />
      </main>
    </>
  );
}
