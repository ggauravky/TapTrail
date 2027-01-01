"use client";

import { useEffect, useId, useState } from "react";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import type { CampaignChoice } from "@/lib/campaigns/queries";

/** The campaigns of the place that is open, or null until they are there. */
export function useCampaigns(): CampaignChoice[] | null {
  const [campaigns, setCampaigns] = useState<CampaignChoice[] | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    fetch("/api/campaigns", { signal: stop.signal })
      .then((reply) => (reply.ok ? (reply.json() as Promise<{ campaigns: CampaignChoice[] }>) : Promise.reject(new Error("No answer"))))
      .then(({ campaigns }) => setCampaigns(campaigns))
      // Without the list the form has no such field, and the server keeps the campaign as it is.
      .catch(() => undefined);
    return () => stop.abort();
  }, []);
  return campaigns;
}

/** Only there for people who have a campaign, so nobody else has to understand it. */
export function CampaignField({ initial, error }: { initial: string; error?: string }) {
  const id = useId();
  const campaigns = useCampaigns();
  const [value, setValue] = useState(initial);
  if (!campaigns || campaigns.length === 0) return null;
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-base font-semibold">
        Campaign
      </Label>
      <Select
        id={id}
        name="campaignId"
        value={value}
        onChange={setValue}
        options={[["", "No campaign"], ...campaigns.map(({ id, name }): [string, string] => [id, name])]}
        className="h-12 w-full max-w-none bg-background text-base font-normal"
      />
      {error ? <p className="text-destructive">{error}</p> : null}
      <p className="text-sm text-muted-foreground">A link is in one campaign at most. All its clicks move with it.</p>
    </div>
  );
}
