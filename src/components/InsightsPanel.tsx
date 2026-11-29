import { useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Cell, Pie, PieChart, ResponsiveContainer, Sector, Tooltip } from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  CircleGauge,
  ReceiptText,
  Sparkles,
  Store,
  Wallet,
} from "lucide-react";
import { generateMonthlyInsights } from "@/lib/ai.functions";
import { Link } from "@tanstack/react-router";
import { CategoryMark } from "@/components/CategoryMark";
import { categoryAppearance } from "@/lib/category-appearance";
import { useReducedMotion } from "@/hooks/useCountUp";
import { localDate } from "@/lib/transaction-input";
import { fetchMonthEvents, type Tracker } from "@/lib/db";
import { useExpenses } from "@/hooks/useTracker";
import {
  calculateMonthOverMonth,
  calculateMonthSummary,
  topSpendingCandidates,
} from "@/lib/insights";
import { formatMoney, monthLabel, percentOf, previousMonthKey, sumMinor } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { AnimatedCount, AnimatedMoney, AnimatedPercent } from "@/components/AnimatedNumber";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function InsightsPanel({ tracker }: { tracker: Tracker }) {
  const { data: expenses = [], isLoading, isError } = useExpenses(tracker.id);
  const currentMonth = localDate().slice(0, 7);
  const [selected, setSelected] = useState(currentMonth);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const budgetId = useId();
  const askAi = useServerFn(generateMonthlyInsights);

  const months = useMemo(() => {
    const keys = new Set(expenses.map((e) => e.spent_on.slice(0, 7)));
    keys.add(currentMonth);
    return [...keys].sort().reverse();
  }, [expenses, currentMonth]);

  const summary = useMemo(
    () =>
      calculateMonthSummary({
        monthKey: selected,
        currency: tracker.currency,
        expenses: expenses
          .filter((e) => e.spent_on.startsWith(selected))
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
    const prev = expenses.filter((e) => e.spent_on.startsWith(prevKey));
    return prev.length || expenses.some((e) => e.spent_on.slice(0, 7) < selected)
      ? sumMinor(prev.map((e) => e.amount_minor))
      : null;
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
      summary.category_breakdown,
      summary.savings,
      previousTotal,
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
                      savings_formatted: formatMoney(
                        summary.savings.savings_minor,
                        tracker.currency,
                      ),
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
    const map = new Map<
      string,
      { merchant: string; total_minor: number; transaction_count: number }
    >();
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

  const chartData = summary.category_breakdown
    .filter((category) => category.total_minor > 0)
    .map((category) => ({ name: category.category, value: category.total_minor }));
  const activeSlice = chartData.findIndex(
    (entry) => entry.name === (hoveredCategory ?? activeCategory),
  );
  const largest = chartData[0]?.name;
  const savings = summary.savings;
  const budgetUsed = savings ? percentOf(savings.spent_minor, savings.budget_minor) : 0;
  const money = (value: number) => formatMoney(value, tracker.currency);

  return (
    <section className="space-y-5">
      <div className="rise-in flex flex-wrap items-end justify-between gap-4">
        <div className="page-heading">
          <h1>Monthly insights</h1>
          <p>See where your money went and how your spending compares.</p>
        </div>
        <Select
          value={selected}
          onValueChange={(month) => {
            setSelected(month);
            setActiveCategory(null);
            setHoveredCategory(null);
          }}
        >
          <SelectTrigger aria-label="Insights month" className="h-11 w-full bg-white sm:w-49">
            <CalendarDays size={16} aria-hidden />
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
        <p className="panel p-6 text-sm text-muted-foreground">Loading expenses…</p>
      ) : isError ? (
        <p className="panel p-6 text-sm text-destructive" role="alert">
          Could not load expenses for this tracker.
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
            <div className="panel midnight-card subtle-lattice rise-in min-w-0 p-5 sm:col-span-3 lg:col-span-1">
              <div className="flex items-center gap-2 text-sm font-medium text-[#dfe6ef]">
                <Wallet size={17} aria-hidden /> Total spending
              </div>
              <p className="numeric mt-3 break-words text-[clamp(2.25rem,4vw,3.6rem)] font-semibold leading-none">
                <AnimatedMoney minor={summary.total_spent_minor} currency={tracker.currency} />
              </p>
              <p className="mt-4 flex items-center gap-1.5 text-xs text-[#dfe6ef]">
                {!mom.available ? (
                  "No earlier month to compare"
                ) : mom.percent_change_total === undefined ? (
                  "New spending"
                ) : mom.percent_change_total === 0 ? (
                  "No change from the previous month"
                ) : (
                  <>
                    {mom.percent_change_total > 0 ? (
                      <ArrowUpRight size={14} />
                    ) : (
                      <ArrowDownRight size={14} />
                    )}
                    <AnimatedPercent value={Math.abs(mom.percent_change_total)} />
                    {mom.percent_change_total > 0 ? "more" : "less"} than the previous month
                  </>
                )}
              </p>
            </div>
            <div
              className="panel rise-in min-w-0 bg-[#dfe6ef] p-5"
              style={{ animationDelay: "65ms" }}
            >
              <ReceiptText size={18} className="text-[#4d6382]" aria-hidden />
              <p className="mt-3 text-sm font-medium text-muted-foreground">Transactions</p>
              <p className="numeric mt-1 text-3xl font-semibold">
                <AnimatedCount value={summary.transaction_count} />
              </p>
            </div>
            <div className="panel rise-in min-w-0 p-5" style={{ animationDelay: "125ms" }}>
              <CircleGauge size={18} className="text-[#4d6382]" aria-hidden />
              <p className="mt-3 text-sm font-medium text-muted-foreground">Average transaction</p>
              <p className="numeric mt-1 break-words text-3xl font-semibold">
                <AnimatedMoney
                  minor={summary.average_transaction_minor}
                  currency={tracker.currency}
                />
              </p>
            </div>
            <div className="panel rise-in min-w-0 p-5" style={{ animationDelay: "185ms" }}>
              {largest ? (
                <CategoryMark category={largest} />
              ) : (
                <ReceiptText size={18} className="text-[#4d6382]" aria-hidden />
              )}
              <p className="mt-2 text-sm font-medium text-muted-foreground">Largest category</p>
              <p className="mt-1 break-words text-lg font-semibold">{largest ?? "—"}</p>
              {chartData[0] && (
                <p className="numeric mt-1 text-sm text-muted-foreground">
                  {money(chartData[0].value)}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <div className="panel rise-in min-w-0 p-5 sm:p-6" style={{ animationDelay: "180ms" }}>
              <h2 className="text-xl font-semibold">Spending composition</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Category breakdown for {monthLabel(selected)}
              </p>
              {chartData.length ? (
                <div className="mt-4 grid items-center gap-4 sm:grid-cols-[minmax(12rem,1fr)_minmax(0,1.25fr)]">
                  <div className="relative mx-auto h-57 w-full max-w-69">
                    <div className="pointer-events-none absolute inset-0 z-1 grid place-content-center text-center">
                      <span className="text-xs font-medium text-muted-foreground">
                        Total spending
                      </span>
                      <span className="numeric mt-0.5 text-lg font-semibold sm:text-xl">
                        <AnimatedMoney
                          minor={summary.total_spent_minor}
                          currency={tracker.currency}
                        />
                      </span>
                    </div>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={chartData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius="69%"
                          outerRadius="92%"
                          paddingAngle={chartData.length > 1 ? 2 : 0}
                          cornerRadius={4}
                          stroke="none"
                          activeIndex={activeSlice}
                          isAnimationActive={!reducedMotion}
                          animationDuration={600}
                          activeShape={(props: React.ComponentProps<typeof Sector>) => (
                            <Sector {...props} outerRadius={(props.outerRadius ?? 0) + 5} />
                          )}
                          onMouseEnter={(entry) => setHoveredCategory(entry.name)}
                          onMouseLeave={() => setHoveredCategory(null)}
                          onClick={(entry) =>
                            setActiveCategory((current) =>
                              current === entry.name ? null : entry.name,
                            )
                          }
                        >
                          {chartData.map((entry) => (
                            <Cell key={entry.name} fill={categoryAppearance(entry.name)[1]} />
                          ))}
                        </Pie>
                        <Tooltip
                          wrapperStyle={{ zIndex: 2 }}
                          contentStyle={{ borderRadius: 10, borderColor: "var(--border)" }}
                          formatter={(value: number, name: string) => [money(value), name]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="space-y-1">
                    {summary.category_breakdown.map((category) => (
                      <li key={category.category}>
                        <button
                          type="button"
                          aria-pressed={activeCategory === category.category}
                          onClick={() =>
                            setActiveCategory((current) =>
                              current === category.category ? null : category.category,
                            )
                          }
                          onMouseEnter={() => setHoveredCategory(category.category)}
                          onMouseLeave={() => setHoveredCategory(null)}
                          className="chart-legend-row flex min-h-12 w-full items-center gap-2 rounded-lg p-1.5 text-left transition-colors hover:bg-muted"
                        >
                          <CategoryMark category={category.category} />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap justify-between gap-x-2 text-xs font-semibold">
                              <span className="break-words">{category.category}</span>
                              <span className="numeric">{money(category.total_minor)}</span>
                            </span>
                            <span className="mt-1 flex items-center gap-2">
                              <span
                                className="h-1 flex-1 overflow-hidden rounded-full bg-secondary"
                                aria-hidden
                              >
                                <span
                                  className="block h-full rounded-full transition-[width] duration-500"
                                  style={{
                                    backgroundColor: categoryAppearance(category.category)[1],
                                    width: `${category.percent_of_total}%`,
                                  }}
                                />
                              </span>
                              <span className="numeric text-xs text-muted-foreground">
                                {category.percent_of_total}%
                              </span>
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="mt-5 rounded-xl border bg-background p-6 text-sm text-muted-foreground">
                  No expenses recorded for {monthLabel(selected)}.
                </div>
              )}
            </div>

            <div className="grid min-w-0 content-start gap-5">
              <div className="panel rise-in min-w-0 p-5 sm:p-6" style={{ animationDelay: "235ms" }}>
                <h2 id={budgetId} className="text-xl font-semibold">
                  Monthly budget
                </h2>
                {savings ? (
                  <>
                    <div className="mt-3 flex flex-wrap items-baseline justify-between gap-1">
                      <span className="numeric text-2xl font-semibold">
                        <AnimatedMoney minor={savings.spent_minor} currency={tracker.currency} />
                      </span>
                      <span className="numeric text-sm text-muted-foreground">
                        of {money(savings.budget_minor)}
                      </span>
                    </div>
                    <div
                      role="meter"
                      aria-labelledby={budgetId}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.max(0, Math.min(100, budgetUsed))}
                      aria-valuetext={`${budgetUsed}% of budget used`}
                      className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"
                    >
                      <span
                        className={`block h-full rounded-full transition-[width] duration-500 ${savings.savings_minor < 0 ? "bg-destructive" : "bg-primary"}`}
                        style={{ width: `${Math.max(0, Math.min(100, budgetUsed))}%` }}
                      />
                    </div>
                    <p
                      className={`mt-3 text-sm ${savings.savings_minor < 0 ? "font-semibold text-destructive" : "text-muted-foreground"}`}
                    >
                      {savings.savings_minor < 0 ? "Over budget by " : "Remaining "}
                      <span className="numeric font-semibold">
                        {money(Math.abs(savings.savings_minor))}
                      </span>
                      <span className="ml-2">· {budgetUsed}% used</span>
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">
                    No budget set.{" "}
                    <Link
                      to="/settings"
                      className="font-semibold text-primary underline underline-offset-4"
                    >
                      Set a monthly budget
                    </Link>
                  </p>
                )}
              </div>
              <div className="panel rise-in min-w-0 p-5 sm:p-6" style={{ animationDelay: "275ms" }}>
                <h2 className="flex items-center gap-2 text-xl font-semibold">
                  <Store size={18} /> Top merchants
                </h2>
                <ul className="mt-2 divide-y text-sm">
                  {topMerchants.length === 0 && (
                    <li className="py-3 text-muted-foreground">
                      No merchants recorded this month.
                    </li>
                  )}
                  {topMerchants.map((merchant) => (
                    <li
                      key={merchant.merchant}
                      className="flex items-baseline justify-between gap-3 py-2.5"
                    >
                      <span className="min-w-0 break-words font-medium">{merchant.merchant}</span>
                      <span className="numeric shrink-0 font-semibold">
                        {money(merchant.total_minor)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <section
            className="panel midnight-card subtle-lattice rise-in p-5 sm:p-7"
            style={{ animationDelay: "310ms" }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-semibold">
                  <Sparkles className="text-[#b8c5d6]" size={19} /> Spending intelligence
                </h2>
                <p className="mt-1 text-sm text-[#dfe6ef]">
                  AI observations based on your recorded spending.
                </p>
              </div>
              <Button
                variant="outline"
                className="border-white/30 bg-transparent text-white hover:bg-white/15 hover:text-white"
                onClick={() => aiQuery.refetch()}
                disabled={aiQuery.isFetching || summary.transaction_count === 0}
              >
                {aiQuery.isFetching ? "Analyzing…" : "Refresh insights"}
              </Button>
            </div>
            {summary.transaction_count === 0 && (
              <p className="mt-5 text-sm text-[#dfe6ef]">
                Add expenses to see observations for this month.
              </p>
            )}
            {aiQuery.isError && (
              <p className="mt-5 text-sm text-[#dfe6ef]" role="status">
                Spending observations are unavailable. You can try refreshing.
              </p>
            )}
            {aiQuery.data && (
              <div className="mt-5 space-y-4 border-t border-white/20 pt-5">
                {mom.available && aiQuery.data.month_over_month.summary && (
                  <p className="max-w-3xl text-sm text-[#dfe6ef]">
                    {aiQuery.data.month_over_month.summary}
                  </p>
                )}
                <div className="grid gap-5 md:grid-cols-2">
                  <div>
                    <h3 className="font-semibold">Spending areas</h3>
                    <ul className="mt-2 space-y-2 text-sm">
                      {(aiQuery.data.top_spending_areas.length
                        ? aiQuery.data.top_spending_areas
                        : topSpendingCandidates(summary).map((c) => ({
                            category: c.category,
                            evidence: `${money(c.total_minor)} across ${c.transaction_count} transactions.`,
                          }))
                      ).map((area) => (
                        <li
                          key={area.category}
                          className="rounded-lg border border-white/15 bg-white/5 p-3"
                        >
                          <p className="font-medium">{area.category}</p>
                          <p className="mt-0.5 text-[#dfe6ef]">{area.evidence}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {aiQuery.data.tips.length > 0 && (
                    <div>
                      <h3 className="font-semibold">Suggestions</h3>
                      <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-[#dfe6ef]">
                        {aiQuery.data.tips.map((tip) => (
                          <li key={tip}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
                {dataNotes && <p className="text-xs text-[#b8c5d6]">{dataNotes}</p>}
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
