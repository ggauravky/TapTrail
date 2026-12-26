"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Field } from "@/components/field";
import { useCopy } from "@/components/use-copy";
import { Button } from "@/components/ui/button";
import { SOURCE_MAX, sourceName, taggedUrl, toCopySource } from "@/lib/links/source";

const places = ["whatsapp", "instagram", "resume", "custom"] as const;

/** Copies of one short link that lead to the same place but are counted apart. */
export function TaggedCopy({ url }: { url: string }) {
  const [place, setPlace] = useState<(typeof places)[number]>("whatsapp");
  const [name, setName] = useState("");
  const source = place === "custom" ? toCopySource(name) : place;
  const tagged = source ? taggedUrl(url, source) : null;
  const [copied, copy] = useCopy(tagged ?? url);

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="text-base font-semibold">Where will you share it?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {places.map((value) => (
            <label
              key={value}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input pt-[0.2em] font-semibold transition-colors duration-150 hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
            >
              <input
                type="radio"
                name="place"
                value={value}
                checked={place === value}
                onChange={() => setPlace(value)}
                className="sr-only"
              />
              {value === "custom" ? "Custom" : sourceName(value)}
            </label>
          ))}
        </div>
      </fieldset>
      {place === "custom" ? (
        <Field
          name="source"
          label="Name of the place"
          autoComplete="off"
          maxLength={SOURCE_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="shop-window"
          hint="Letters, numbers and hyphens. Visitors can see it in the link."
        />
      ) : null}
      <div>
        <p className="font-semibold">Copy to share</p>
        <p className="mt-1 min-h-10 rounded-lg border bg-background px-3 py-2 break-all">
          {tagged?.replace(/^https?:\/\//, "") ?? (
            <span className="text-muted-foreground">Enter a name first.</span>
          )}
        </p>
      </div>
      <Button size="lg" className="w-full" disabled={!tagged} onClick={copy}>
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}
