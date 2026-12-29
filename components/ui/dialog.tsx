"use client";

import { Dialog as Base } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

export const Dialog = Base.Root;
export const DialogTrigger = Base.Trigger;

/** Centred on wide screens, a sheet from the bottom edge on phones. */
export function DialogContent({
  title,
  description,
  className,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const popup = useRef<HTMLDivElement>(null);
  return (
    <Base.Portal>
      <Base.Backdrop className="fixed inset-0 z-50 bg-black/45 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 dark:bg-black/65" />
      <Base.Popup
        ref={popup}
        // Start in the first field, except on touch, where the keyboard would cover the sheet.
        initialFocus={(from) =>
          from === "touch" ? popup.current : (popup.current?.querySelector("input") ?? true)
        }
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-2xl border bg-popover p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-popover-foreground shadow-float outline-none",
          "transition-[opacity,transform] duration-250 ease-out-soft data-ending-style:translate-y-8 data-ending-style:opacity-0 data-starting-style:translate-y-8 data-starting-style:opacity-0",
          "sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(32rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6 sm:data-ending-style:-translate-y-[47%] sm:data-starting-style:-translate-y-[47%]",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <Base.Title className="text-xl font-semibold tracking-tight">{title}</Base.Title>
            {description ? (
              <Base.Description className="mt-1 break-words text-muted-foreground">
                {description}
              </Base.Description>
            ) : null}
          </div>
          <Base.Close
            render={<Button variant="ghost" size="icon" className="-mt-1.5 -mr-2" />}
            aria-label="Close"
          >
            <X aria-hidden="true" />
          </Base.Close>
        </div>
        <div className="mt-5">{children}</div>
      </Base.Popup>
    </Base.Portal>
  );
}
