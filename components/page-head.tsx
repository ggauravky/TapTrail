/** The title at the top of every dashboard and admin page. `children` are controls beside it. */
export function PageHead({ title, text, children }: { title: React.ReactNode; text?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 sm:mb-8">
      <div className="min-w-0">
        <h1 className="text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {text ? <div className="mt-2 max-w-[62ch] text-pretty text-muted-foreground">{text}</div> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}
