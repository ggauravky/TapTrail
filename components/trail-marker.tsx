import { cn } from "cn";

/** Painted trail blaze: solid for an active link, hollow for a disabled one. */
export function TrailMarker({
  active = true,
  className,
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block h-5 w-2.5 shrink-0 rounded-[2px]",
        active ? "bg-marker" : "border-2 border-muted-foreground",
        className,
      )}
    />
  );
}
