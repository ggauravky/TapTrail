import { ChevronDown } from "lucide-react";
import { cn } from "cn";

/** The browser's own list, so it works well on phones. Give it a `label`, or an `id` with a label beside it. */
export function Select({
  label,
  id,
  name,
  value,
  onChange,
  options,
  disabled,
  className,
}: {
  label?: string;
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: [value: string, label: string][];
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className="relative">
      <select
        id={id}
        name={name}
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-11 max-w-48 cursor-pointer appearance-none truncate rounded-lg border border-input bg-card pr-10 pl-3.5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/60 disabled:cursor-default disabled:opacity-60",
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
