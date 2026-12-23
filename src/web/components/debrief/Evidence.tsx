import type { Scorecard } from "../../../shared/types";
import { shortAt } from "../../lib/debriefResult";
import { MinusIcon, PlusIcon, WarnIcon } from "../icons";
import { cn } from "../ui";

type Evidence = Scorecard["dimensions"][number]["evidence"][number];

const SOURCE_LABEL: Record<Evidence["source"], string> = { candidate: "", board: "on the board", code: "in the code" };
const MISSING_LABEL: Record<Evidence["source"], string> = {
  candidate: "Not found in the transcript",
  board: "Not found on the board",
  code: "Not found in the code",
};

/** One quote the judge used, with a warning only when it is not in the saved record. */
export function EvidenceItem({ evidence, verified, point }: { evidence: Evidence; verified: boolean | undefined; point?: string }) {
  const plus = evidence.polarity === "plus";
  const where = [SOURCE_LABEL[evidence.source], evidence.at ? `at ${shortAt(evidence.at)}` : ""].filter(Boolean).join(" ");
  return (
    <li className="flex gap-2">
      <span className={cn("mt-1 shrink-0", plus ? "text-success" : "text-destructive")}>
        {plus ? <PlusIcon size={12} aria-hidden="true" /> : <MinusIcon size={12} aria-hidden="true" />}
        <span className="sr-only">{plus ? "For you:" : "Against you:"}</span>
      </span>
      <div className="min-w-0 break-words text-ui">
        {point ? <p className="text-foreground">{point}</p> : null}
        <p>
          <q className={point ? "text-muted-foreground" : "text-foreground"}>{evidence.quote}</q>
          {where ? <span className="whitespace-nowrap text-muted-foreground"> {where}</span> : null}
        </p>
        {verified === false ? (
          <p className="flex items-center gap-1 text-meta font-medium text-warning" title="The judge quoted words that are not in the saved record. Treat this evidence with care.">
            <WarnIcon size={12} />
            {MISSING_LABEL[evidence.source]}
          </p>
        ) : null}
      </div>
    </li>
  );
}
