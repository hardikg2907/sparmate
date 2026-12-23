import type { PublicStepCheck } from "../../shared/types";

/**
 * True while a guided round holds a step's checklist back: no check has finished and no items came with it. A count
 * would then read as "nothing covered", when it means "not looked at yet".
 */
export function isUnchecked(step: PublicStepCheck | undefined): boolean {
  return !step || (step.checkedAt === null && step.items.length === 0);
}
