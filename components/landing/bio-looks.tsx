"use client";

import { useState } from "react";
import { cn } from "cn";

type Look = { id: string; name: string; className: string };

const Page = ({ look, html }: { look: Look; html: string }) => <div className={cn("look h-full overflow-hidden", look.className)} dangerouslySetInnerHTML={{ __html: html }} />;

const button =
  "min-h-11 rounded-full px-5 font-medium transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-white aria-pressed:bg-white aria-pressed:text-landing-green";

/** The laptop is the editor, the phone is what visitors get. A draft changes only the first. */
export function BioLooks({ looks, html, address }: { looks: Look[]; html: string; address: string }) {
  const [edited, setEdited] = useState(looks[0]);
  const [published, setPublished] = useState(looks[0]);
  const [draft, setDraft] = useState(false);
  const waiting = draft && edited !== published;

  return (
    <div className="mt-10 sm:mt-14">
      <div role="img" aria-label={`Sample bio page in the look ${edited.name}, on a laptop and a phone`}>
        <div inert className="relative mx-auto w-[20.5rem] sm:w-[38rem] lg:w-[56rem]">
          <div className="mr-auto w-[18.5rem] rounded-xl bg-landing-night p-1.5 shadow-float ring-1 ring-white/10 sm:w-[34rem] sm:p-2 lg:w-[50rem]">
            <div className="h-[11.5rem] overflow-hidden rounded-lg sm:h-[21rem] lg:h-[31rem]">
              <div className="h-[46rem] w-[74rem] origin-top-left scale-[0.24] sm:scale-[0.446] lg:scale-[0.663]">
                <Page look={edited} html={html} />
              </div>
            </div>
          </div>
          <div className="relative z-10 -mt-24 ml-auto h-[17rem] w-[8.5rem] rounded-[1.4rem] bg-landing-night p-1 shadow-float ring-1 ring-white/20 sm:-mt-56 sm:h-[24rem] sm:w-[12rem] sm:rounded-[1.9rem] sm:p-1.5 lg:-mt-96 lg:h-[31rem] lg:w-[15.5rem] lg:rounded-[2.4rem]">
            <div className="size-full overflow-hidden rounded-[1.2rem] sm:rounded-[1.6rem] lg:rounded-[2.1rem]">
              <div className="h-[50rem] w-[24rem] origin-top-left scale-[0.3334] sm:scale-[0.469] lg:scale-[0.615]">
                <Page look={published} html={html} />
              </div>
            </div>
          </div>
        </div>
      </div>
      <p role="status" className="mx-auto mt-6 min-h-12 max-w-[46ch] text-center text-pretty text-landing-green-soft">
        {waiting ? "Your draft is on the laptop. Visitors still see the old page." : draft ? "Choose a look. Visitors see it only after you publish." : `Live at ${address}. Sample data.`}
      </p>
      <div className="mt-3 flex flex-col items-center gap-4">
        <div role="group" aria-label="Look of the page" className="flex flex-wrap justify-center gap-1.5">
          {looks.map((look) => (
            <button
              key={look.id}
              type="button"
              aria-pressed={look.id === edited.id}
              className={cn(button, "bg-white/10 hover:bg-white/20")}
              onClick={() => {
                setEdited(look);
                if (!draft) setPublished(look);
              }}
            >
              {look.name}
            </button>
          ))}
        </div>
        <div role="group" aria-label="State of the page" className="grid grid-cols-2 gap-1 rounded-full bg-black/20 p-1">
          <button type="button" aria-pressed={draft} className={button} onClick={() => setDraft(true)}>
            Draft
          </button>
          <button
            type="button"
            aria-pressed={!draft}
            className={button}
            onClick={() => {
              setDraft(false);
              setPublished(edited);
            }}
          >
            Published
          </button>
        </div>
      </div>
    </div>
  );
}
