import Link from "next/link";
import { MessagePanel } from "@/components/message-panel";
import { buttonVariants } from "@/components/ui/button";

export default function CampaignNotFound() {
  return (
    <MessagePanel title="This campaign is not here" text="It may have been removed, or it belongs to another place. Its links still work.">
      <Link href="/dashboard/campaigns" className={buttonVariants()}>
        See all campaigns
      </Link>
    </MessagePanel>
  );
}
