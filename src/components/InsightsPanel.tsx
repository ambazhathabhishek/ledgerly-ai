import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Sector, Tooltip } from "recharts";
import { TrendingDown, TrendingUp } from "lucide-react";
import { generateMonthlyInsights } from "@/lib/ai.functions";
import { fetchMonthEvents, type Tracker } from "@/lib/db";
import { useExpenses } from "@/hooks/useTracker";
import {
  calculateMonthOverMonth,
  calculateMonthSummary,
  topSpendingCandidates,
} from "@/lib/insights";
import { formatMoney, monthKey, monthLabel, previousMonthKey, sumMinor } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { AnimatedCount, AnimatedMoney, AnimatedPercent } from "@/components/AnimatedNumber";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const CHART_COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
  "var(--color-chart-6)",
  "var(--color-chart-7)",
  "var(--color-chart-8)",
];

export function InsightsPanel({ tracker }: { tracker: Tracker }) {
  const { data: expenses = [], isLoading } = useExpenses(tracker.id);
  const [selected, setSelected] = useState(monthKey(new Date()));
  const [activeSlice, setActiveSlice] = useState<number | null>(null);
  const askAi = useServerFn(generateMonthlyInsights);

  const months = useMemo(() => {
    const keys = new Set(expenses.map((e) => e.month_key));
    keys.add(monthKey(new Date()));
    return [...keys].sort().reverse();
  }, [expenses]);

  const summary = useMemo(
    () =>
      calculateMonthSummary({
        monthKey: selected,
        currency: tracker.currency,
        expenses: expenses
          .filter((e) => e.month_key === selected)
          .map((e) => ({
            amount_minor: e.amount_minor,
            category: e.category,
            merchant: e.merchant,
          })),
        budgetMinor: tracker.monthly_budget_minor,
      }),
    [expenses, selected, tracker],
  );

  const previousTotal = useMemo(() => {
    const prevKey = previousMonthKey(selected);
    const prev = expenses.filter((e) => e.month_key === prevKey);
    return prev.length > 0 ? sumMinor(prev.map((e) => e.amount_minor)) : null;
  }, [expenses, selected]);

  const mom = calculateMonthOverMonth(summary.total_spent_minor, previousTotal);

  const eventsQuery = useQuery({
    queryKey: ["month-events", tracker.id, selected],
    queryFn: () => fetchMonthEvents(tracker.id, selected),
  });

  const dataNotes = useMemo(() => {
    const events = eventsQuery.data ?? [];
    if (events.length === 0) return null;
    const edited = events.filter((e) => e.event_type === "edited").length;
    const deleted = events.filter((e) => e.event_type === "deleted").length;
    return `This month had ${edited} edited and ${deleted} deleted transaction(s).`;
  }, [eventsQuery.data]);

  const aiQuery = useQuery({
    queryKey: [
      "insights-ai",
      tracker.id,
      selected,
      summary.total_spent_minor,
      summary.transaction_count,
      dataNotes,
    ],
    enabled: summary.transaction_count > 0,
    staleTime: 1000 * 60 * 30,
    retry: false,
    queryFn: () =>
      askAi({
        data: {
          payload: {
            current_month: {
              month: monthLabel(selected),
              currency: tracker.currency,
              total_spent: formatMoney(summary.total_spent_minor, tracker.currency),
              total_spent_minor: summary.total_spent_minor,
              transaction_count: summary.transaction_count,
              category_breakdown: summary.category_breakdown.map((c) => ({
                ...c,
                total_formatted: formatMoney(c.total_minor, tracker.currency),
                merchants: c.merchants.slice(0, 5).map((m) => ({
                  ...m,
                  total_formatted: formatMoney(m.total_minor, tracker.currency),
                })),
              })),
              ...(summary.savings
                ? {
                    savings: {
                      ...summary.savings,
                      budget_formatted: formatMoney(summary.savings.budget_minor, tracker.currency),
                      savings_formatted: formatMoney(summary.savings.savings_minor, tracker.currency),
                    },
                  }
                : {}),
            },
            ...(mom.available
              ? {
                  previous_month_summary: {
                    month: monthLabel(previousMonthKey(selected)),
                    total_spent: formatMoney(mom.previous_total_minor ?? 0, tracker.currency),
                    percent_change_total: mom.percent_change_total,
                  },
                }
              : {}),
            month_over_month: mom,
            data_notes: dataNotes,
          },
        },
      }),
  });

  const topMerchants = useMemo(() => {
    const map = new Map<string, { merchant: string; total_minor: number; transaction_count: number }>();
    for (const category of summary.category_breakdown) {
      for (const m of category.merchants) {
        if (m.merchant === "Unspecified") continue;
        const existing = map.get(m.merchant);
        if (existing) {
          existing.total_minor += m.total_minor;
          existing.transaction_count += m.transaction_count;
        } else {
          map.set(m.merchant, { ...m });
        }
      }
    }
    return [...map.values()].sort((a, b) => b.total_minor - a.total_minor).slice(0, 5);
  }, [summary]);

  const chartData = summary.category_breakdown.map((c) => ({
    name: c.category,
    value: c.total_minor / 100,
    percent: c.percent_of_total,
  }));

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">Monthly insights</h1>
        <Select value={selected} onValueChange={setSelected}>
          <SelectTrigger className="ml-auto w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((key) => (
              <SelectItem key={key} value={key}>
                {monthLabel(key)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : summary.transaction_count === 0 ? (
        <div className="panel p-8 text-center text-sm text-muted-foreground">
          No expenses recorded for {monthLabel(selected)} yet.
        </div>
      ) : (
        <>
          <div key={selected} className="grid gap-4 sm:grid-cols-3">
            <div className="panel lift rise-in p-5">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Total spent</p>
              <p className="numeric mt-2 text-3xl">
                <AnimatedMoney minor={summary.total_spent_minor} currency={tracker.currency} />
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                <AnimatedCount value={summary.transaction_count} /> transactions
              </p>
            </div>

            {summary.savings && (
              <div className="panel lift rise-in p-5" style={{ animationDelay: "80ms" }}>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  Savings vs budget
                </p>
                <p
                  className={`numeric mt-2 text-3xl ${
                    summary.savings.savings_minor < 0 ? "text-destructive" : "text-success"
                  }`}
                >
                  <AnimatedMoney
                    minor={summary.savings.savings_minor}
                    currency={tracker.currency}
                  />
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {summary.savings.savings_percent}% of{" "}
                  {formatMoney(summary.savings.budget_minor, tracker.currency)}
                </p>
              </div>
            )}

            {mom.available && (
              <div className="panel lift rise-in p-5" style={{ animationDelay: "160ms" }}>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  vs previous month
                </p>
                <p
                  className={`numeric mt-2 flex items-center gap-2 text-3xl ${
                    (mom.percent_change_total ?? 0) > 0 ? "text-destructive" : "text-success"
                  }`}
                >
                  {(mom.percent_change_total ?? 0) > 0 ? (
                    <TrendingUp className="size-6" />
                  ) : (
                    <TrendingDown className="size-6" />
                  )}
                  <AnimatedPercent value={mom.percent_change_total ?? 0} />
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  was {formatMoney(mom.previous_total_minor ?? 0, tracker.currency)}
                </p>
              </div>
            )}
          </div>

          <div className="panel lift rise-in p-5" style={{ animationDelay: "200ms" }}>
            <h2 className="text-lg font-semibold">Where it went</h2>
            <div className="mt-4 h-80">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="45%"
                    outerRadius="75%"
                    paddingAngle={2}
                    animationDuration={700}
                    activeIndex={activeSlice ?? undefined}
                    activeShape={(props: any) => (
                      <Sector {...props} outerRadius={(props.outerRadius as number) + 8} />
                    )}
                    onMouseEnter={(_: unknown, index: number) => setActiveSlice(index)}
                    onMouseLeave={() => setActiveSlice(null)}
                  >
                    {chartData.map((entry, index) => (
                      <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-popover)",
                      border: "1px solid var(--color-border)",
                      borderRadius: "0.75rem",
                      color: "var(--color-popover-foreground)",
                    }}
                    formatter={(value: number, name: string) => [
                      formatMoney(Math.round(value * 100), tracker.currency),
                      name,
                    ]}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-4 space-y-1 text-sm">
              {summary.category_breakdown.map((c) => (
                <li
                  key={c.category}
                  className="flex justify-between gap-3 rounded-lg px-2 py-1 transition-colors hover:bg-secondary/60"
                >
                  <span>{c.category}</span>
                  <span className="numeric text-muted-foreground">
                    {formatMoney(c.total_minor, tracker.currency)} · {c.percent_of_total}% ·{" "}
                    {c.transaction_count} txns
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel lift rise-in p-5" style={{ animationDelay: "260ms" }}>
            <h2 className="text-lg font-semibold">Top merchants</h2>
            <ul className="mt-3 space-y-1 text-sm">
              {topMerchants.length === 0 && (
                <li className="text-muted-foreground">No merchants recorded this month.</li>
              )}
              {topMerchants.map((m) => (
                <li
                  key={m.merchant}
                  className="flex justify-between gap-3 rounded-lg px-2 py-1 transition-colors hover:bg-secondary/60"
                >
                  <span>{m.merchant}</span>
                  <span className="numeric text-muted-foreground">
                    {formatMoney(m.total_minor, tracker.currency)} · {m.transaction_count} txns
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel lift rise-in p-5" style={{ animationDelay: "320ms" }}>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-semibold">What this means</h2>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto"
                onClick={() => aiQuery.refetch()}
                disabled={aiQuery.isFetching}
              >
                {aiQuery.isFetching ? "Thinking…" : "Refresh"}
              </Button>
            </div>

            {aiQuery.isLoading && (
              <p className="mt-3 text-sm text-muted-foreground">Reading your month…</p>
            )}
            {aiQuery.isError && (
              <p className="mt-3 text-sm text-destructive">
                {(aiQuery.error as Error).message}
              </p>
            )}

            {aiQuery.data && (
              <div className="mt-4 space-y-5">
                {mom.available && aiQuery.data.month_over_month.summary && (
                  <p className="text-sm">{aiQuery.data.month_over_month.summary}</p>
                )}

                <div>
                  <h3 className="text-sm font-semibold text-muted-foreground">
                    Top spending areas
                  </h3>
                  <ol className="mt-2 space-y-2">
                    {(aiQuery.data.top_spending_areas.length
                      ? aiQuery.data.top_spending_areas
                      : topSpendingCandidates(summary).map((c) => ({
                          category: c.category,
                          evidence: `${formatMoney(c.total_minor, tracker.currency)} across ${c.transaction_count} transactions.`,
                        }))
                    ).map((area) => (
                      <li key={area.category} className="lift pop-in rounded-xl bg-secondary/50 p-3">
                        <p className="font-medium">{area.category}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{area.evidence}</p>
                      </li>
                    ))}
                  </ol>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-muted-foreground">Tips</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                    {aiQuery.data.tips.map((tip) => (
                      <li key={tip}>{tip}</li>
                    ))}
                  </ul>
                </div>

                {dataNotes && <p className="text-xs text-muted-foreground">{dataNotes}</p>}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
