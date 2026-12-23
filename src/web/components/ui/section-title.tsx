import type { ReactNode } from "react";

/** A section starts with its heading and the space above it: no rule and no box. */
export function SectionTitle({ children, aside, id, focusable }: { children: ReactNode; aside?: ReactNode; id?: string; focusable?: boolean }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id={id} tabIndex={focusable ? -1 : undefined} className="shrink-0 text-lead font-bold text-foreground">
        {children}
      </h2>
      {aside ? <div className="text-ui text-muted-foreground">{aside}</div> : null}
    </div>
  );
}
