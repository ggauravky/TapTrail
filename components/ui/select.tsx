import { ChevronDown } from "lucide-react";
import { cn } from "cn";

/** The browser's own list, so it works well on phones. */
export function Select({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [value: string, label: string][];
  className?: string;
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-11 max-w-48 cursor-pointer appearance-none truncate rounded-lg border border-input bg-card pt-[0.15em] pr-10 pl-3.5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60",
          className,
        )}
      >
        {options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}
