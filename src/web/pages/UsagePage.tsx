import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { DRILL_INFO, type DrillType } from "../../shared/drills";
import { api, type UsageSummaryResponse } from "../backend";
import { PageHeader, PageShell } from "../components/PageShell";
import { TRACK_TITLE_SHORT } from "../components/study";
import { Alert, Button, Disclosure, EmptyState, SectionTitle, Skeleton, cn } from "../components/ui";
import { useCountUp } from "../hooks/useCountUp";
import { dayMonth } from "../lib/dates";
import { MODE_LABEL, formatDate, roleLabel } from "../lib/format";
import { Link } from "../router";

export function UsagePage({ initial }: { initial?: UsageSummaryResponse } = {}) {
  const [data, setData] = useState<UsageSummaryResponse | null>(initial ?? null);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    api
      .usage()
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load usage data.");
        setLoading(false);
      });
  };

  useEffect(() => {
    document.title = "Usage · Sparmate";
  }, []);

  useEffect(() => {
    if (!initial) load();
  }, [initial]);

  return (
    <PageShell className="max-w-[1104px]">
      <div className="space-y-10">
        <PageHeader title="Usage" />
        {loading ? (
          <UsageSkeleton />
        ) : error ? (
          <Alert
            tone="bad"
            role="alert"
            title="Failed to load usage"
            actions={
              <Button variant="default" onClick={load}>
                Try again
              </Button>
            }
          >
            {error}
          </Alert>
        ) : !data || data.totals.calls === 0 ? (
          <EmptyUsage trackingSince={data?.trackingSince ?? null} />
        ) : (
          <UsageContent data={data} />
        )}
      </div>
    </PageShell>
  );
}

function UsageSkeleton() {
  return (
    <div className="space-y-10">
      <span role="status" className="sr-only">
        Loading usage statistics…
      </span>
      <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="space-y-3">
          <Skeleton className="h-14 w-44" />
          <Skeleton className="h-4 w-56" />
        </div>
        <Skeleton className="h-36 w-full" />
      </div>
      <div className="divide-y divide-border border-t border-border">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex h-11 items-center justify-between gap-4">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3.5 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyUsage({ trackingSince }: { trackingSince: string | null }) {
  return (
    <div className="space-y-8">
      <EmptyState
        title="No usage recorded yet"
        action={
          <Button asChild variant="default">
            <Link href="/">Start a practice round</Link>
          </Button>
        }
      >
        Once you run interview or guided rounds, or generate custom problems, your model calls, token counts, cache performance and API-equivalent costs will show up here.
      </EmptyState>
      <UsageNotes trackingSince={trackingSince} />
    </div>
  );
}

const count = (n: number) => n.toLocaleString();
const percent = (rate: number) => `${(rate * 100).toFixed(1)}%`;
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

function usd(value: number): string {
  return `$${value < 0.01 ? value.toFixed(4) : value.toFixed(3)}`;
}

/** A headline amount has two decimals, unless that would round a small cost to nothing. */
function money(value: number): string {
  return `$${value > 0 && value < 0.01 ? value.toFixed(4) : value.toFixed(2)}`;
}

function CostSummary({ data }: { data: UsageSummaryResponse }) {
  const { totals, byDay, trackingSince } = data;
  const estimated = totals.estimatedCalls ?? 0;
  const recent = byDay.reduce((sum, day) => sum + day.costUsd, 0);
  const shown = useCountUp(recent, { duration: 700 });
  const mark = estimated > 0 ? "≈" : "";
  // With nothing older than the chart, the all-time figure would repeat the headline.
  const older = totals.costUsd - recent >= 0.005;
  return (
    <section aria-labelledby="cost-heading" className="grid items-end gap-x-12 gap-y-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <h2 id="cost-heading" className="sr-only">
        Cost
      </h2>
      <div className="self-start">
        <p className="text-mega font-bold tabular-nums">
          {mark}
          {money(recent === 0 ? 0 : shown)}
        </p>
        <p className="mt-2 text-ui text-muted-foreground">
          API-equivalent cost of the last 30 days.
          {older ? ` ${mark}${money(totals.costUsd)} in total${trackingSince ? ` since ${formatDate(trackingSince)}` : ""}.` : ""}
        </p>
        {estimated > 0 ? (
          <p className="mt-1 text-meta text-muted-foreground">≈ because {plural(estimated, "call is", "calls are")} priced from token counts, as the model gave no figure.</p>
        ) : null}
      </div>
      <DailyCostChart days={byDay} />
    </section>
  );
}

function FactRows({ label, rows }: { label: string; rows: { name: string; value: string; note?: string }[] }) {
  return (
    <dl aria-label={label} className="divide-y divide-border border-t border-border">
      {rows.map((row) => (
        <div key={row.name} className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-ui">
          <dt className="text-muted-foreground">{row.name}</dt>
          <dd className="ml-auto flex items-baseline gap-2 text-right tabular-nums">
            {row.note ? <span className="text-meta text-muted-foreground">{row.note}</span> : null}
            <span className="font-semibold text-foreground">{row.value}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

type Column<T> = { head: string; cell: (row: T) => ReactNode; numeric?: boolean };

/** A compact table on the page: hairlines between rows and no outer box. A wide one scrolls sideways inside itself. */
function DataTable<T>({ label, columns, rows, rowKey }: { label: string; columns: Column<T>[]; rows: readonly T[]; rowKey: (row: T) => string }) {
  const edge = "py-2.5 pr-4 last:pr-0";
  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className="w-full text-left text-ui">
        <thead>
          <tr className="border-b border-border text-meta text-muted-foreground">
            {columns.map((column) => (
              <th key={column.head} scope="col" className={cn(edge, "whitespace-nowrap font-medium", column.numeric && "text-right")}>
                {column.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column, i) => (
                <td key={column.head} className={cn(edge, column.numeric ? "whitespace-nowrap text-right tabular-nums text-muted-foreground" : i === 0 && "text-foreground")}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const SPEND_COLUMNS = <T extends { calls: number; inputTokens: number; outputTokens: number; cacheHitRate: number; costUsd: number }>(): Column<T>[] => [
  { head: "Calls", numeric: true, cell: (r) => count(r.calls) },
  { head: "Tokens", numeric: true, cell: (r) => count(r.inputTokens + r.outputTokens) },
  { head: "Hit rate", numeric: true, cell: (r) => percent(r.cacheHitRate) },
  { head: "Cost", numeric: true, cell: (r) => <span className="font-semibold text-foreground">{usd(r.costUsd)}</span> },
];

interface ProblemRow {
  key: string;
  title: string;
  track: UsageSummaryResponse["byProblem"][number]["track"];
  rounds: number | null;
  split: boolean;
  usage: UsageSummaryResponse["byProblem"][number];
}

/** The calls no problem owns get rows of their own, so the table adds up to the total. */
function problemRows({ byProblem, unassigned }: UsageSummaryResponse): ProblemRow[] {
  const rows: ProblemRow[] = byProblem.map((p) => ({ key: p.problemId, title: p.problemTitle, track: p.track, rounds: p.rounds, split: true, usage: p }));
  if (unassigned?.preparation) rows.push({ key: "preparation", title: "Preparing your own questions", track: null, rounds: null, split: false, usage: unassigned.preparation });
  if (unassigned?.other) rows.push({ key: "other", title: "Other calls", track: null, rounds: null, split: true, usage: unassigned.other });
  return rows;
}

const PROBLEM_COLUMNS: Column<ProblemRow>[] = [
  {
    head: "Problem",
    cell: (r) => (
      <span className="block min-w-44">
        {r.title}
        {r.track ? <span className="block text-meta text-muted-foreground">{TRACK_TITLE_SHORT[r.track]}</span> : null}
      </span>
    ),
  },
  { head: "Rounds", numeric: true, cell: (r) => r.rounds ?? "—" },
  { head: "Calls", numeric: true, cell: (r) => count(r.usage.calls) },
  { head: "Input tokens", numeric: true, cell: (r) => count(r.usage.inputTokens) },
  { head: "Output tokens", numeric: true, cell: (r) => count(r.usage.outputTokens) },
  { head: "Cache hit rate", numeric: true, cell: (r) => percent(r.usage.cacheHitRate) },
  { head: "Rounds cost", numeric: true, cell: (r) => (r.split ? usd(r.usage.roundCost) : "—") },
  { head: "Drills cost", numeric: true, cell: (r) => (r.split ? usd(r.usage.drillCost) : "—") },
  { head: "Total cost", numeric: true, cell: (r) => <span className="font-semibold text-foreground">{usd(r.usage.costUsd)}</span> },
];

const ROUND_COLUMNS: Column<UsageSummaryResponse["bySession"][number]>[] = [
  { head: "Date", cell: (s) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(s.date)}</span> },
  {
    head: "Problem",
    cell: (s) => (
      <span className="block min-w-44 text-foreground">
        {s.problemTitle}
        {s.mode ? <span className="block text-meta text-muted-foreground">{MODE_LABEL[s.mode]}</span> : null}
      </span>
    ),
  },
  {
    head: "Round",
    cell: (s) =>
      s.discarded ? (
        <span className="whitespace-nowrap text-muted-foreground">Discarded</span>
      ) : (
        <Link href={`/session/${s.sessionId}`} aria-label={`Open the ${s.problemTitle} round of ${formatDate(s.date)}`} className="rounded-sm text-primary-text hover:underline">
          Open
        </Link>
      ),
  },
  { head: "Calls", numeric: true, cell: (s) => count(s.calls) },
  { head: "Input tokens", numeric: true, cell: (s) => count(s.inputTokens) },
  { head: "Output tokens", numeric: true, cell: (s) => count(s.outputTokens) },
  { head: "Cache hit rate", numeric: true, cell: (s) => percent(s.cacheHitRate) },
  { head: "Cost", numeric: true, cell: (s) => <span className="font-semibold text-foreground">{usd(s.costUsd)}</span> },
];

function UsageContent({ data }: { data: UsageSummaryResponse }) {
  const { totals, bySession, byRole, byModel, byDay, trackingSince, drills } = data;
  const failed = totals.failedCalls ?? 0;
  const discarded = totals.discardedRounds ?? 0;
  const problems = problemRows(data);
  const activeDays = byDay.filter((day) => day.calls > 0).reverse();

  return (
    <div className="reveal-children space-y-12">
      <CostSummary data={data} />

      <div className="grid items-start gap-x-12 gap-y-12 lg:grid-cols-2">
        <section aria-labelledby="totals-heading">
          <SectionTitle id="totals-heading">Calls and tokens</SectionTitle>
          <FactRows
            label="Calls and tokens"
            rows={[
              { name: "Model calls", value: count(totals.calls), note: failed > 0 ? `${count(failed)} failed` : undefined },
              { name: "Rounds tracked", value: count(totals.rounds), note: discarded > 0 ? `${count(discarded)} discarded, cost kept` : undefined },
              { name: "Input tokens", value: count(totals.inputTokens), note: "Without cache reads" },
              { name: "Output tokens", value: count(totals.outputTokens) },
              { name: "Cache hit rate", value: percent(totals.cacheHitRate), note: `${count(totals.cacheReadTokens)} read` },
            ]}
          />
        </section>
        <DrillsSection drills={drills} />
      </div>

      <div className="grid items-start gap-x-12 gap-y-12 lg:grid-cols-2">
        <section aria-labelledby="models-heading" className="min-w-0">
          <SectionTitle id="models-heading">By model</SectionTitle>
          <DataTable
            label="Usage by model"
            rows={byModel}
            rowKey={(m) => m.model}
            columns={[{ head: "Model", cell: (m) => <span className="break-all">{m.model}</span> }, ...SPEND_COLUMNS<(typeof byModel)[number]>()]}
          />
        </section>
        <section aria-labelledby="roles-heading" className="min-w-0">
          <SectionTitle id="roles-heading">By role</SectionTitle>
          <DataTable
            label="Usage by role"
            rows={byRole}
            rowKey={(r) => r.role}
            columns={[{ head: "Role", cell: (r) => roleLabel(r.role) }, ...SPEND_COLUMNS<(typeof byRole)[number]>()]}
          />
        </section>
      </div>

      <section aria-labelledby="details-heading" className="space-y-3">
        <SectionTitle id="details-heading">Details</SectionTitle>
        <Disclosure summary={`By problem, ${count(problems.length)}`}>
          <DataTable label="Usage by problem" rows={problems} rowKey={(r) => r.key} columns={PROBLEM_COLUMNS} />
        </Disclosure>
        <Disclosure summary={`By round, ${count(bySession.length)}`}>
          <DataTable label="Usage by round" rows={bySession} rowKey={(s) => s.sessionId} columns={ROUND_COLUMNS} />
        </Disclosure>
        <Disclosure summary={`By day, ${count(activeDays.length)} with calls`}>
          <DataTable
            label="Usage by day"
            rows={activeDays}
            rowKey={(d) => d.date}
            columns={[
              { head: "Date", cell: (d) => formatDate(d.date) },
              { head: "Calls", numeric: true, cell: (d) => count(d.calls) },
              { head: "Tokens", numeric: true, cell: (d) => count(d.inputTokens + d.outputTokens) },
              { head: "Cost", numeric: true, cell: (d) => usd(d.costUsd) },
            ]}
          />
        </Disclosure>
      </section>

      <UsageNotes trackingSince={trackingSince} />
    </div>
  );
}

const DRILLS_SHOWN = 20;

function drillKindTitle(kind: string | null): string {
  if (kind === null) return "Earlier drills";
  return Object.hasOwn(DRILL_INFO, kind) ? DRILL_INFO[kind as DrillType].title : kind;
}

function DrillsSection({ drills }: { drills: UsageSummaryResponse["drills"] }) {
  const [showAll, setShowAll] = useState(false);
  const attempts = showAll ? drills.byAttempt : drills.byAttempt.slice(0, DRILLS_SHOWN);
  return (
    <section aria-labelledby="drills-heading" className="min-w-0 space-y-4">
      <div>
        <SectionTitle id="drills-heading">Drills</SectionTitle>
        {drills.calls === 0 ? (
          <p className="text-ui text-muted-foreground">No drills graded yet. Their cost will show here.</p>
        ) : (
          <FactRows
            label="Drills"
            rows={[
              { name: "Drill cost", value: usd(drills.cost), note: "Spent grading answers" },
              { name: "Attempts", value: count(drills.attempts), note: "Graded and kept" },
              { name: "Grader calls", value: count(drills.calls), note: drills.failedCalls > 0 ? `${count(drills.failedCalls)} failed` : undefined },
            ]}
          />
        )}
      </div>
      {drills.calls > 0 ? (
        <>
          <Disclosure summary="By drill kind">
            <DataTable
              label="Usage by drill kind"
              rows={drills.byKind}
              rowKey={(k) => k.kind ?? "earlier"}
              columns={[
                { head: "Drill kind", cell: (k) => drillKindTitle(k.kind) },
                { head: "Attempts", numeric: true, cell: (k) => count(k.attempts) },
                { head: "Calls", numeric: true, cell: (k) => count(k.calls) },
                { head: "Cost", numeric: true, cell: (k) => usd(k.cost) },
              ]}
            />
          </Disclosure>
          {drills.byAttempt.length > 0 ? (
            <Disclosure summary={`By attempt, ${count(drills.byAttempt.length)}`}>
              <DataTable
                label="Usage by drill attempt"
                rows={attempts}
                rowKey={(a) => a.attemptId}
                columns={[
                  { head: "Date", cell: (a) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(a.date)}</span> },
                  { head: "Drill kind", cell: (a) => <span className="text-foreground">{drillKindTitle(a.kind)}</span> },
                  { head: "Problem", cell: (a) => <span className="text-foreground">{a.problemTitle}</span> },
                  {
                    head: "Calls",
                    numeric: true,
                    cell: (a) => (
                      <>
                        {a.calls}
                        {a.failedCalls > 0 ? <span className="ml-2 text-meta">{a.failedCalls} failed</span> : null}
                      </>
                    ),
                  },
                  { head: "Cost", numeric: true, cell: (a) => usd(a.cost) },
                ]}
              />
              {drills.byAttempt.length > DRILLS_SHOWN ? (
                <Button variant="link" className="mt-1 px-0 max-sm:min-h-10" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
                  {showAll ? "Show fewer" : `Show all ${count(drills.byAttempt.length)}`}
                </Button>
              ) : null}
            </Disclosure>
          ) : null}

          {drills.unfinished && drills.unfinished.attempts > 0 ? (
            <p className="text-meta text-muted-foreground">
              {plural(drills.unfinished.attempts, "drill was", "drills were")} not finished: started over, failed or still open ({usd(drills.unfinished.cost)},{" "}
              {plural(drills.unfinished.calls, "call", "calls")}). The cost is in the total, but they are not attempts.
            </p>
          ) : null}
          {drills.earlier.calls > 0 ? (
            <p className="text-meta text-muted-foreground">
              {plural(drills.earlier.calls, "grader call", "grader calls")} ({usd(drills.earlier.cost)}) were recorded before drills had ids, so they have no row by attempt.
            </p>
          ) : null}
        </>
      ) : null}
      {drills.legacyAttempts ? (
        <p className="text-meta text-muted-foreground">
          {plural(drills.legacyAttempts, "earlier attempt was", "earlier attempts were")} saved before drill costs were recorded, so{" "}
          {drills.legacyAttempts === 1 ? "it has" : "they have"} no cost. They stay in the drill history and in the week count on Progress.
        </p>
      ) : null}
    </section>
  );
}

/** A calendar day in the app's date style; anything else is shown as it came. */
const axisDay = (day?: string): string => (day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? dayMonth(day) : (day ?? ""));

const dayDetail = (day: UsageSummaryResponse["byDay"][number]): string =>
  day.calls === 0
    ? `${axisDay(day.date)}: no calls`
    : `${axisDay(day.date)}: ${usd(day.costUsd)}, ${plural(day.calls, "call", "calls")}, ${count(day.inputTokens + day.outputTokens)} tokens`;

/** One bar a day. The line above the plot names the day under the pointer or the keyboard, so no figure hides in a hover box. */
function DailyCostChart({ days }: { days: UsageSummaryResponse["byDay"] }) {
  const [active, setActive] = useState<number | null>(null);
  const [tabStop, setTabStop] = useState(days.length - 1);
  const bars = useRef<(HTMLButtonElement | null)[]>([]);
  const maxCost = Math.max(0.001, ...days.map((d) => d.costUsd));
  const peak = days.reduce<UsageSummaryResponse["byDay"][number] | null>((best, d) => (d.costUsd > (best?.costUsd ?? 0) ? d : best), null);
  const shown = active === null ? undefined : days[active];

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: days.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    bars.current[Math.min(days.length - 1, Math.max(0, next))]?.focus();
  };

  return (
    <div role="group" aria-label="Daily cost, last 30 days" className="min-w-0">
      <p className="mb-2 min-h-10 text-meta tabular-nums text-muted-foreground sm:min-h-5">
        {shown ? dayDetail(shown) : peak ? `Highest day ${usd(peak.costUsd)}, ${axisDay(peak.date)}` : "No cost in these days"}
      </p>
      <div className="flex h-32 items-stretch gap-0.5 border-b border-border" onMouseLeave={() => setActive(null)}>
        {days.map((day, index) => (
          <button
            key={day.date}
            ref={(el) => {
              bars.current[index] = el;
            }}
            type="button"
            tabIndex={index === tabStop ? 0 : -1}
            aria-label={dayDetail(day)}
            onMouseEnter={() => setActive(index)}
            onClick={() => setActive(index)}
            onFocus={() => {
              setActive(index);
              setTabStop(index);
            }}
            onBlur={() => setActive(null)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className="flex min-w-0 flex-1 cursor-default flex-col justify-end rounded-t-sm transition-colors hover:bg-muted focus-visible:bg-muted"
          >
            <span
              aria-hidden="true"
              className={cn("block w-full rounded-t", day.costUsd > 0 ? "bg-chart-1" : "")}
              style={{ height: day.costUsd > 0 ? `${Math.max(3, (day.costUsd / maxCost) * 100)}%` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-meta tabular-nums text-muted-foreground">
        <span>{axisDay(days[0]?.date)}</span>
        <span>{axisDay(days[days.length - 1]?.date)}</span>
      </div>
    </div>
  );
}

function UsageNotes({ trackingSince }: { trackingSince: string | null }) {
  const dateFormatted = trackingSince ? formatDate(trackingSince) : null;
  return (
    <div className="max-w-2xl space-y-1.5 border-t border-border pt-4 text-meta text-muted-foreground">
      <p>Cost is what the same calls would cost on the API. On a Claude plan you pay by plan limits, not by this amount.</p>
      <p>
        A failed call counts in every total. A model process that stops before it reports its usage counts with the tokens seen until then. A discarded round and a drill you
        started over count too.
      </p>
      <p>
        {dateFormatted
          ? `Tracking started on ${dateFormatted}; rounds before that show no data.`
          : "Tracking started when this feature was installed; rounds before that show no data."}
      </p>
    </div>
  );
}
