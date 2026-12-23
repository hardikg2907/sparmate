import type { Standing } from "../lib/standing";
import { CheckIcon, PauseIcon, RedoIcon } from "./icons";
import { Badge, cn } from "./ui";

const LOOK = {
  open: { tone: "accent", Icon: PauseIcon },
  redo: { tone: "warn", Icon: RedoIcon },
  passed: { tone: "good", Icon: CheckIcon },
} as const;

/** Where a problem stands. Colour, icon and words say the same thing, so none of them has to be read alone. */
export function StandingPill({ standing, className }: { standing: Standing | null; className?: string }) {
  if (!standing) return null;
  if (standing.kind === "later") return <span className={cn("whitespace-nowrap text-meta text-muted-foreground", className)}>{standing.label}</span>;
  const { tone, Icon } = LOOK[standing.kind];
  return (
    <Badge tone={tone} className={className}>
      <Icon size={13} />
      {standing.label}
    </Badge>
  );
}
