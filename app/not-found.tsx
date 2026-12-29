import type { Metadata } from "next";
import Link from "next/link";
import { MessagePage } from "@/components/message-page";
import { buttonVariants } from "@/components/ui/button";
import { pages } from "@/lib/pages";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <MessagePage title="This trail ends here" text="The address may be mistyped, or the link was turned off.">
      <Link href="/" className={buttonVariants({ size: "lg" })}>
        Go to TapTrail
      </Link>
      <Link href={pages.mcp.path as never} className={buttonVariants({ variant: "outline", size: "lg" })}>
        Read the docs
      </Link>
    </MessagePage>
  );
}
