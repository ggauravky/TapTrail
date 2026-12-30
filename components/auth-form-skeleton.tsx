import { cn } from "cn";
import { Skeleton } from "@/components/ui/skeleton";

const Field = () => (
  <>
    <Skeleton className="mt-6 h-4 w-24" />
    <Skeleton className="mt-2 h-11" />
  </>
);

/** Clerk's own words, so people can read them before its script is there. */
const words = {
  in: { title: "Sign in to TapTrail", text: "Welcome back! Please sign in to continue" },
  up: { title: "Create your account", text: "Welcome! Please fill in the details to get started." },
};

/** The place of Clerk's form until its script is there, in the same size, so nothing moves when it comes. */
export function AuthFormSkeleton({ signUp = false }: { signUp?: boolean }) {
  const { title, text } = words[signUp ? "up" : "in"];
  return (
    <div
      role="status"
      className={cn("flex w-full flex-col", signUp ? "h-[36.75rem] max-[379px]:h-[38.25rem]" : "h-[30.875rem]")}
    >
      <span className="sr-only">Loading the form</span>
      <div aria-hidden="true" className="-mx-px -mt-px text-center">
        <p className="text-3xl font-semibold tracking-tight">{title}</p>
        <p className="mt-1 text-muted-foreground">{text}</p>
      </div>
      <Skeleton className="mt-8 h-11 rounded-full" />
      <div className="mt-8 border-t" />
      <Field />
      {signUp ? <Field /> : null}
      <Skeleton className="mt-8 h-11 rounded-full" />
      <Skeleton className="mx-auto mt-9 h-4 w-48" />
    </div>
  );
}
