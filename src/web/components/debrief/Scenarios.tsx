import { useState } from "react";
import type { Scorecard } from "../../../shared/types";
import { CheckIcon, CrossIcon } from "../icons";
import { Card, Badge } from "../ui";
import { sharedCauses } from "../../lib/scenarios";
import { ExpandRow } from "./shared";

// The cause the server gives every scenario of a file that did not compile.
const NOT_COMPILED = "Did not compile";

/** The demo scenarios of a code round, as one row that opens the causes and the table. */
export function TestResults({ scorecard }: { scorecard: Scorecard }) {
  const [open, setOpen] = useState(false);
  const scenarios = scorecard.lldScenarios;
  const passed = scenarios.filter((scenario) => scenario.pass).length;
  const shared = sharedCauses(scenarios);
  const compiled = !scenarios.every((scenario) => scenario.cause === NOT_COMPILED);
  const line = scenarios.length === 0 ? "The scenarios did not run" : compiled ? `${passed} of ${scenarios.length} scenarios pass` : "The code did not compile";
  return (
    <section id="scenarios" aria-labelledby="scenarios-heading">
      <h2 id="scenarios-heading" className="mb-1.5 text-body font-semibold">
        Test results
      </h2>
      <ul className="border-t border-border">
        <ExpandRow id="scenario-row" open={open} onToggle={() => setOpen(!open)} name={line} columns="@[30rem]:grid-cols-[minmax(0,1fr)_1.5rem]">
          {scenarios.length > 0 ? (
            <>
              {shared.length > 0 ? (
                <ul className="mb-2 space-y-1 text-ui leading-snug text-foreground">
                  {shared.map((group) => (
                    <li key={group.cause}>
                      {group.names.length} of {scenarios.length} scenarios fail for one cause: {group.cause}.{" "}
                      <span className="text-muted-foreground">({group.names.join("; ")})</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Card className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-muted text-ui font-semibold text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-2.5">
                        Scenario
                      </th>
                      <th scope="col" className="w-24 px-4 py-2.5">
                        Result
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Detail
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {scenarios.map((scenario) => (
                      <tr key={scenario.name} className="align-top">
                        <th scope="row" className="px-4 py-3 text-ui font-medium">
                          {scenario.name}
                        </th>
                        <td className="px-4 py-3">
                          {scenario.pass ? (
                            <Badge tone="good">
                              <CheckIcon size={12} />
                              Pass
                            </Badge>
                          ) : (
                            <Badge tone="bad">
                              <CrossIcon size={12} />
                              Fail
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-ui leading-snug text-muted-foreground">
                          {scenario.detail}
                          {!scenario.pass && scenario.cause ? <span className="mt-1 block text-foreground">Cause: {scenario.cause}</span> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </>
          ) : null}
        </ExpandRow>
      </ul>
    </section>
  );
}
