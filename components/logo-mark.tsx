import { cn } from "cn";

/**
 * Two offset marks painted on a tree tell hikers "the trail turns here",
 * which is what a short link does. app/icon.svg is the same drawing.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="7" fill="#17513b" />
      <rect x="7" y="12.5" width="8" height="14" rx="2" fill="#fff" />
      <rect x="17" y="5.5" width="8" height="14" rx="2" fill="#f2b705" />
    </svg>
  );
}
