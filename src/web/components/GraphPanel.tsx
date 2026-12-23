import { useEffect } from "react";
import { splitGraphText } from "../lib/graphText";
import type { GraphState, SessionActions } from "../session/types";
import { CrossIcon } from "./icons";
import { Button, Tooltip } from "./ui";

/**
 * The board as the interviewer reads it: plain text, built from the boxes and arrows. Showing it lets the
 * candidate fix an unlabeled box or a loose arrow before the interviewer misreads it.
 */
export function GraphPanel({ graph, actions, onClose }: { graph: GraphState; actions: SessionActions; onClose: () => void }) {
  useEffect(() => {
    // Ask for the current text on open and after each board change, so the panel never depends on a
    // push message having reached this tab.
    actions.refreshGraph();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = actions.onBoardActivity(() => {
      clearTimeout(timer);
      timer = setTimeout(actions.refreshGraph, 1600);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [actions]);

  const parsed = splitGraphText(graph.text);
  const warnings = graph.warnings.length > 0 ? graph.warnings : parsed.warnings;
  const body = parsed.body.trim();

  return (
    <section
      aria-label="What the interviewer sees"
      className="absolute inset-x-0 bottom-0 z-30 flex max-h-[52%] min-h-[9rem] animate-in fade-in-0 slide-in-from-bottom-1 animation-duration-200 flex-col border-t border-border bg-card"
    >
      <header className="flex items-center justify-between gap-3 px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="shrink-0 whitespace-nowrap text-ui font-semibold">What the interviewer sees</h2>
          {warnings.length > 0 ? <span className="shrink-0 text-meta tabular-nums text-warning">{warnings.length === 1 ? "1 note" : `${warnings.length} notes`}</span> : null}
          <span className="hidden min-w-0 truncate text-meta text-muted-foreground md:inline">
            The text form of your board. Label every box and connect every arrow so it reads correctly.
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button size="sm" variant="ghost" onClick={actions.refreshGraph}>
            Refresh
          </Button>
          <Tooltip content="Hide what the interviewer sees">
            <Button size="icon-sm" variant="ghost" onClick={onClose} aria-label="Hide what the interviewer sees">
              <CrossIcon size={14} />
            </Button>
          </Tooltip>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
        {warnings.length > 0 ? (
          <ul className="mb-2 space-y-1 text-ui text-warning" aria-label="Board warnings">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}
        {body ? (
          <pre className="whitespace-pre-wrap break-words border-t border-border pt-2 font-mono text-ui leading-relaxed text-foreground">{body}</pre>
        ) : (
          <p className="py-2 text-ui text-muted-foreground">The board is empty. The interviewer sees nothing until something is drawn.</p>
        )}
      </div>
    </section>
  );
}
