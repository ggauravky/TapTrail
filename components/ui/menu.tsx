"use client";

import { Menu as Base } from "@base-ui/react/menu";
import { cn } from "cn";

export const Menu = Base.Root;
export const MenuTrigger = Base.Trigger;
export const MenuRadioGroup = Base.RadioGroup;

const item =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 outline-none select-none data-highlighted:bg-accent data-disabled:opacity-50 sm:min-h-9 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";

export function MenuContent({ children }: { children: React.ReactNode }) {
  return (
    <Base.Portal>
      <Base.Positioner align="end" sideOffset={6} collisionPadding={12} className="z-50 outline-none">
        <Base.Popup className="min-w-48 origin-(--transform-origin) rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-float outline-none transition-[opacity,transform] duration-150 ease-out-soft data-ending-style:scale-97 data-ending-style:opacity-0 data-starting-style:scale-97 data-starting-style:opacity-0">
          {children}
        </Base.Popup>
      </Base.Positioner>
    </Base.Portal>
  );
}

export function MenuItem({ className, ...props }: Base.Item.Props) {
  return <Base.Item className={cn(item, className as string)} {...props} />;
}

export function MenuRadioItem({ className, ...props }: Base.RadioItem.Props) {
  return (
    <Base.RadioItem
      closeOnClick
      className={cn(item, "data-checked:font-semibold", className as string)}
      {...props}
    />
  );
}

/** A trail mark beside the chosen option. */
export function MenuCheck() {
  return (
    <Base.RadioItemIndicator className="ml-auto h-4 w-2 rounded-[2px] bg-marker ring-1 ring-foreground/25" />
  );
}
