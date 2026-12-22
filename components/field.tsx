import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FieldProps = Omit<React.ComponentProps<typeof Input>, "id"> & {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  prefix?: string;
};

export function Field({ name, label, hint, error, prefix, ...input }: FieldProps) {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ");
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-base font-semibold">
        {label}
      </Label>
      <div className="flex items-stretch">
        {prefix ? (
          <span className="hidden items-center rounded-l-lg border border-r-0 border-input bg-muted px-3 text-muted-foreground sm:flex">
            {prefix}
          </span>
        ) : null}
        <Input
          {...input}
          id={id}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`h-12 bg-background px-3 dark:bg-background text-base md:text-base ${prefix ? "sm:rounded-l-none" : ""}`}
        />
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-destructive">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
