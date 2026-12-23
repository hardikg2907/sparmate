import type { ReactNode } from "react";
import { ChevronRightIcon } from "../icons";
import { cn } from "../ui";

/** A text button for an action that must not compete with the page's one primary button. */
export const QUIET =
  "rounded-sm text-ui font-medium text-muted-foreground underline decoration-border-strong underline-offset-4 transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-55 max-md:py-2.5";

/**
 * One row that opens in place. `cells` are its columns after the name; without `children` there is nothing to open,
 * so the row is plain text. The chevron column stays either way, so the columns line up.
 */
export function ExpandRow({
  id,
  open,
  onToggle,
  name,
  cells,
  columns,
  children,
}: {
  id: string;
  open: boolean;
  onToggle: () => void;
  name: ReactNode;
  cells?: ReactNode;
  /** The grid template once the column is wide enough: the name, one track per cell, then the chevron. */
  columns: string;
  children?: ReactNode;
}) {
  const panel = `${id}-panel`;
  const grid = cn("grid min-h-11 w-full grid-cols-[minmax(0,1fr)_1.5rem] items-center py-1.5 text-left text-ui", columns);
  const inner = (
    <>
      <span className="min-w-0 break-words font-medium text-foreground">{name}</span>
      {/* In a narrow column the cells wrap under the name. */}
      <span className="col-start-1 flex flex-wrap gap-x-4 tabular-nums text-muted-foreground @[30rem]:contents">{cells}</span>
    </>
  );
  return (
    <li id={id} className="scroll-mt-4">
      {children ? (
        <button type="button" aria-expanded={open} aria-controls={open ? panel : undefined} onClick={onToggle} className={cn(grid, "rounded-sm hover:bg-muted")}>
          {inner}
          <ChevronRightIcon
            size={16}
            className={cn(
              "col-start-2 row-start-1 justify-self-end text-muted-foreground transition-transform duration-150 @[30rem]:col-start-auto @[30rem]:row-start-auto",
              open && "rotate-90",
            )}
          />
        </button>
      ) : (
        <div className={grid}>{inner}</div>
      )}
      {children && open ? (
        <div id={panel} className="pb-5 pt-1">
          {children}
        </div>
      ) : null}
    </li>
  );
}

/** Which rows of a list are open. */
export function toggled(open: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(open);
  if (!next.delete(id)) next.add(id);
  return next;
}
