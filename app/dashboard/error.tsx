"use client";

import { captureError } from "@/lib/sentry/browser";
import { useEffect } from "react";
import { MessagePanel } from "@/components/message-panel";
import { Button } from "@/components/ui/button";

export default function DashboardError({ error, retry }: { error: Error; retry: () => void }) {
  useEffect(() => {
    captureError(error);
  }, [error]);

  return (
    <MessagePanel
      alert
      title="This page could not be loaded"
      text="Your links are safe and keep working. Check your connection, then load the page again."
    >
      <Button onClick={() => retry()}>Load again</Button>
    </MessagePanel>
  );
}
