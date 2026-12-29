import Link from "next/link";
import { MessagePanel } from "@/components/message-panel";
import { buttonVariants } from "@/components/ui/button";

export default function LinkNotFound() {
  return (
    <MessagePanel title="Link not found" text="It may have been deleted, or it belongs to another account.">
      <Link href="/dashboard/links" className={buttonVariants()}>
        See your links
      </Link>
    </MessagePanel>
  );
}
