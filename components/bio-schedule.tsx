"use client";

import { CalendarClock } from "lucide-react";
import { useState } from "react";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { inTime, type Card } from "@/lib/bio/design";
import { readInstant, toInstant, toLocalInput } from "@/lib/links/expiry";

/** Why visitors do not get a card at this moment, as far as its dates go. */
export const timeNote = (card: Card) => (inTime(card) ? null : card.until && Date.parse(card.until) <= Date.now() ? "Ended" : "Starts later");

function Moment({ name, label, value, error, hint, onChange }: { name: string; label: string; value: string | null; error?: string; hint?: string; onChange: (to: string | null) => void }) {
  const [local, setLocal] = useState(() => (value ? toLocalInput(value) : ""));
  // A half-typed date reads as empty, which must not be saved as "no date".
  const [half, setHalf] = useState(false);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    // Changed by undo, and not by typing here.
    if (toInstant(local, value) !== (value ?? "")) setLocal(value ? toLocalInput(value) : "");
  }
  return (
    <Field
      name={name}
      label={label}
      type="datetime-local"
      value={local}
      error={half ? "Finish this date, or remove the dates." : error}
      hint={hint}
      onBlur={(event) => setHalf(event.target.validity.badInput || (event.target.value !== "" && !readInstant(toInstant(event.target.value, value))))}
      onChange={(event) => {
        setLocal(event.target.value);
        const moment = toInstant(event.target.value, value);
        if (moment === "" && !event.target.validity.badInput) onChange(null);
        else if (readInstant(moment)) {
          setHalf(false);
          onChange(moment);
        }
      }}
    />
  );
}

/** From when until when visitors get a card. */
export function Schedule({ card, onChange }: { card: Card; onChange: (dates: { from: string | null; until: string | null }) => void }) {
  const { from, until } = card;
  const [open, setOpen] = useState(Boolean(from ?? until));
  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}><CalendarClock aria-hidden="true" /> Show only for a time</Button>
    );
  }
  const reversed = from && until && Date.parse(from) >= Date.parse(until);
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="font-semibold">Show only for a time</legend>
      <p className="text-sm text-pretty text-muted-foreground">For a sale or an event. Leave one empty for no start or no end. The card stays here in the editor.</p>
      <Moment name="from" label="From" value={from} onChange={(next) => onChange({ from: next, until })} />
      <Moment
        name="until"
        label="Until"
        value={until}
        error={reversed ? "The end has to be after the start." : undefined}
        hint={`Your local time, ${Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll("_", " ")}.`}
        onChange={(next) => onChange({ from, until: next })}
      />
      <Button
        variant="ghost"
        className="-ml-4"
        onClick={() => {
          onChange({ from: null, until: null });
          setOpen(false);
        }}
      >
        Always show it
      </Button>
    </fieldset>
  );
}
