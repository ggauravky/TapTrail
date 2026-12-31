import { cn } from "cn";

/** The first letter instead of the photo at Google, so opening a page tells Google nothing. */
export const Initial = ({ name, email, className }: { name: string; email: string; className?: string }) => (
  <span
    aria-hidden="true"
    className={cn("flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground", className)}
  >
    {[...(name.trim() || email)][0]?.toUpperCase()}
  </span>
);
