"use client";

import { ChevronDown, X } from "lucide-react";
import { useState } from "react";
import { CampaignField } from "@/components/campaign-field";
import { Field } from "@/components/field";
import type { LinkItem } from "@/components/link-actions";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/links/actions";
import { toInstant, toLocalInput } from "@/lib/links/expiry";
import { cleanTag, PASSWORD_MAX, TAG_LENGTH_MAX, TAGS_MAX } from "@/lib/links/options";
import { readUtm, setUtm, UTM_FIELDS } from "@/lib/links/utm";
import { ADVISORY, threats, type Threat } from "@/lib/security/threats";

type Errors = NonNullable<FormState["errors"]>;

const checkbox = "size-5 shrink-0 accent-trail outline-none focus-visible:ring-3 focus-visible:ring-ring/60";

/** Closed until needed, and held open while something inside needs fixing. */
function Section({ title, force, children }: { title: string; force?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      open={open || force}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group rounded-xl border"
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 font-semibold outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
        />
      </summary>
      <div className="space-y-5 px-4 pt-2 pb-5">{children}</div>
    </details>
  );
}

const utmFields = {
  source: { label: "Source", placeholder: "newsletter" },
  medium: { label: "Medium", placeholder: "email" },
  campaign: { label: "Campaign", placeholder: "spring-menu" },
};

function TagInput({ initial, error }: { initial: string[]; error?: string }) {
  const [tags, setTags] = useState(initial);
  const [draft, setDraft] = useState("");

  const add = (typed: string[]) =>
    setTags((now) => [...new Set([...now, ...typed.map(cleanTag).filter(Boolean)])]);
  const commit = () => {
    add([draft]);
    setDraft("");
  };
  const change = (value: string) => {
    const parts = value.split(",");
    setDraft(parts.pop() ?? "");
    if (parts.length > 0) add(parts);
  };

  return (
    <div>
      {tags.length > 0 ? (
        <ul aria-label="Tags on this link" className="mb-3 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag} className="flex max-w-full items-center rounded-lg bg-trail-tint pl-3 font-semibold">
              <span className="truncate">{tag}</span>
              <input type="hidden" name="tag" value={tag} />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove tag ${tag}`}
                onClick={() => setTags((now) => now.filter((other) => other !== tag))}
                className="[&_svg]:mt-0 pt-0"
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {/* Named like the tags above, so one that was typed but not added is saved too. */}
      <Field
        name="tag"
        label="Tags"
        autoComplete="off"
        maxLength={(TAG_LENGTH_MAX + 2) * TAGS_MAX}
        value={draft}
        onChange={(event) => change(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !draft.trim() || event.nativeEvent.isComposing) return;
          event.preventDefault();
          commit();
        }}
        error={error}
        hint="Press Enter or type a comma after each one. Only you see them."
      />
    </div>
  );
}

function ExpiryInput({ initial, error }: { initial: string | null; error?: string }) {
  const [local, setLocal] = useState(() => (initial ? toLocalInput(initial) : ""));
  // A half-typed date reads as empty, which must not be saved as "never expires".
  const [incomplete, setIncomplete] = useState(false);
  const [round, setRound] = useState(0);
  const value = incomplete ? "incomplete" : toInstant(local, initial);
  return (
    <div>
      <input type="hidden" name="expiresAt" value={value} />
      <Field
        key={round}
        name="expiresLocal"
        label="Stops working on"
        type="datetime-local"
        value={local}
        onChange={(event) => {
          setLocal(event.target.value);
          setIncomplete(event.target.validity.badInput);
        }}
        onBlur={(event) => setIncomplete(event.target.validity.badInput)}
        error={error}
        hint={`Your local time, ${Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll("_", " ")}.`}
      />
      {value ? (
        <Button
          variant="ghost"
          className="mt-1 -ml-4"
          onClick={() => {
            setLocal("");
            setIncomplete(false);
            setRound((now) => now + 1);
          }}
        >
          Remove date
        </Button>
      ) : null}
    </div>
  );
}

const advice =
  "inline-flex min-h-11 items-center rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/60";

export function AliasField({
  host,
  value,
  onChange,
  error,
}: {
  host: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <Field
      name="alias"
      label="Short name (optional)"
      prefix={`${host}/`}
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      maxLength={50}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={error}
      hint="Leave it empty for a random 7-character code. A name cannot be changed later."
    />
  );
}

/** Campaign, tags, end date, click limit and password: the same for an address and an image. */
export function LinkOptions({ link, campaign = "", errors = {} }: { link?: LinkItem; /** Chosen at the start, for a new link. */ campaign?: string; errors?: Errors }) {
  const [limit, setLimit] = useState(link?.clickLimit?.toString() ?? "");
  const [password, setPassword] = useState("");
  const [removing, setRemoving] = useState(false);
  return (
    <>
    <CampaignField initial={link?.campaign?.id ?? campaign} error={errors.campaign} />
    <Section
      title="Limits, password and tags"
      force={Boolean(errors.tags || errors.expiresAt || errors.clickLimit || errors.password)}
    >
      <TagInput initial={link?.tags ?? []} error={errors.tags} />
      <ExpiryInput initial={link?.expiresAt ?? null} error={errors.expiresAt} />
      <Field
        name="clickLimit"
        label="Stops after this many clicks"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={7}
        value={limit}
        onChange={(event) => setLimit(event.target.value)}
        error={errors.clickLimit}
        hint={
          link && link.clicks > 0
            ? `Leave it empty for no limit. The ${link.clicks.toLocaleString("en")} clicks so far count too.`
            : "Leave it empty for no limit. Bots and previews don’t count."
        }
      />
      <div>
        <Field
          name="password"
          label={link?.locked ? "New password" : "Password"}
          type="password"
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          disabled={removing}
          value={removing ? "" : password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          hint={
            link?.locked
              ? "Leave it empty to keep the current one, which TapTrail cannot show."
              : "Visitors enter it before the link opens. Leave it empty for none."
          }
        />
        {link?.locked ? (
          <label className="mt-1 flex min-h-11 w-fit cursor-pointer items-center gap-3 font-semibold">
            <input
              type="checkbox"
              name="removePassword"
              checked={removing}
              onChange={(event) => setRemoving(event.target.checked)}
              className={checkbox}
            />
            Remove the password
          </label>
        ) : null}
      </div>
    </Section>
    </>
  );
}

/** Every setting a link can have, shared by the forms that create and edit one. */
export function LinkFields({
  link,
  start = "",
  errors = {},
  confirmHost,
  threat,
  campaign,
  children,
}: {
  link?: LinkItem;
  /** The address of a new link that is there from the start. */
  start?: string;
  campaign?: string;
  errors?: Errors;
  /** The host that looks like a well-known site, when the owner has to confirm it. */
  confirmHost?: string;
  /** What Google Safe Browsing says about the address. */
  threat?: Threat;
  /** Shown right after the address. */
  children?: React.ReactNode;
}) {
  const [address, setAddress] = useState(link?.destination ?? start);
  // The address is the only copy of these values, so the two can never disagree.
  const utm = readUtm(address);
  const hasUtm = UTM_FIELDS.some((field) => utm[field]);

  if (link?.image) {
    return (
      <>
        <p className="text-pretty text-muted-foreground">
          This link shows your image. To share another one, make a new link.
        </p>
        <LinkOptions link={link} errors={errors} />
      </>
    );
  }

  return (
    <>
      <Field
        name="destination"
        label={link ? "Leads to" : "Address to shorten"}
        type="url"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        required
        placeholder="https://"
        value={address}
        onChange={(event) => setAddress(event.target.value)}
        error={errors.destination}
        hint={link ? "The short link and its QR code stay the same." : undefined}
      />
      {threat ? (
        <p className="-mt-2 flex flex-wrap items-center gap-x-4 text-sm text-muted-foreground">
          <a href={ADVISORY} target="_blank" rel="noreferrer" className={advice}>
            Advisory provided by Google
          </a>
          <a href={threats[threat].more.href} target="_blank" rel="noreferrer" className={advice}>
            {threats[threat].more.label}
          </a>
          <span>It can be wrong.</span>
        </p>
      ) : null}
      {confirmHost ? (
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 font-semibold">
          <input key={confirmHost} type="checkbox" name="confirmHost" value={confirmHost} className={checkbox} />
          <span className="min-w-0 wrap-anywhere">I checked {confirmHost}, and it is the right site</span>
        </label>
      ) : null}
      {children}

      <Section title="UTM tags">
        <p className="text-muted-foreground">
          {address.trim()
            ? "Added to the address, for analytics tools on the page it leads to."
            : "Enter the address first."}
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          {UTM_FIELDS.map((field) => (
            <Field
              key={field}
              name={`utm-${field}`}
              {...utmFields[field]}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={100}
              disabled={!address.trim()}
              value={utm[field]}
              onChange={(event) => setAddress(setUtm(address.trim(), field, event.target.value))}
            />
          ))}
        </div>
        {hasUtm ? (
          <div>
            <p className="font-semibold">Visitors arrive at</p>
            <p className="mt-1 rounded-lg border bg-background px-3 py-2 break-all">{address}</p>
          </div>
        ) : null}
      </Section>

      <LinkOptions link={link} campaign={campaign} errors={errors} />
    </>
  );
}
