"use client";

import { Toast } from "@base-ui/react/toast";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

const manager = Toast.createToastManager();

/** Short result of an action, read out by screen readers. */
export const toast = (title: string, type: "done" | "error" = "done") =>
  manager.add({ title, type, priority: type === "error" ? "high" : "low", timeout: type === "error" ? 8000 : 3500 });

function List() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((item) => (
    <Toast.Root
      key={item.id}
      toast={item}
      className="mt-2 flex w-full items-center gap-3 rounded-xl border bg-popover py-1.5 pr-1.5 pl-4 text-popover-foreground shadow-float transition-[opacity,transform] duration-250 ease-out-soft data-ending-style:translate-y-3 data-ending-style:opacity-0 data-starting-style:translate-y-3 data-starting-style:opacity-0"
    >
      <span
        aria-hidden="true"
        className={`h-4 w-2 shrink-0 rounded-[2px] ${item.type === "error" ? "bg-destructive" : "bg-marker"}`}
      />
      <Toast.Title className="min-w-0 flex-1 font-semibold" />
      <Toast.Close render={<Button variant="ghost" size="icon" />} aria-label="Dismiss">
        <X aria-hidden="true" />
      </Toast.Close>
    </Toast.Root>
  ));
}

export function Toaster() {
  return (
    <Toast.Provider toastManager={manager}>
      <Toast.Portal>
        <Toast.Viewport className="fixed right-4 bottom-4 left-4 z-60 outline-none sm:left-auto sm:w-88">
          <List />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
