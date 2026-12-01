import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  CircleGauge,
  Layers3,
  Repeat2,
  Wallet,
} from "lucide-react";
import { AnimatedMoney } from "@/components/AnimatedNumber";
import { CategoryMark } from "@/components/CategoryMark";
import { Button } from "@/components/ui/button";
import { useExpenses } from "@/hooks/useTracker";
import { categoryAppearance } from "@/lib/category-appearance";
import {
  analyzeComparison,
  comparisonMonthOptions,
  comparisonPresets,
  normalizeComparisonSelection,
  recentComparisonMonths,
  type Comparison,
  type ComparisonPreset,
  type SpendingChange,
} from "@/lib/comparison";
import type { Tracker } from "@/lib/db";
import { formatMoney, monthLabel, type CurrencyCode } from "@/lib/money";
import { localDate } from "@/lib/transaction-input";

const shortMonth = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});
function shortLabel(key: string) {
  return shortMonth.format(new Date(`${key}-01T00:00:00Z`));
}

function changeLabel(change: SpendingChange, money: (minor: number) => string) {
  if (!change.difference) return "No change";
  const sign = change.difference < 0 ? "−" : "+";
  const amount = sign + money(Math.abs(change.difference));
  if (change.percent === null) return `${amount} · New spending`;
  const magnitude = Math.abs(change.percent);
  const percent = magnitude === 0 ? "<0.1%" : `${sign}${magnitude}%`;
  return `${amount} · ${percent}`;
}

export function ComparePanel({ tracker }: { tracker: Tracker }) {
  const { data: expenses, isLoading, isError } = useExpenses(tracker.id);
  const current = localDate().slice(0, 7);
  const [preset, setPreset] = useState<ComparisonPreset | "custom">(2);
  const [custom, setCustom] = useState<string[]>([]);
  const [draft, setDraft] = useState<string[] | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const money = (minor: number) => formatMoney(minor, tracker.currency);
  const options = useMemo(
    () => comparisonMonthOptions(expenses ?? [], current),
    [expenses, current],
  );
  const comparison = useMemo(
    () =>
      analyzeComparison(
        expenses ?? [],
        preset === "custom" ? custom : recentComparisonMonths(current, preset),
        tracker.currency,
      ),
    [expenses, preset, custom, current, tracker.currency],
  );
  const monthKeys = comparison.months.map((month) => month.key);
  const validDraft = draft ? normalizeComparisonSelection(draft, options) : null;
  const activeCategory =
    comparison.categories.find((item) => item.name === category) ?? comparison.categories[0];
  const missing = comparison.months.length - comparison.knownCount;

  return (
    <section className="space-y-5">
      <div className="page-heading rise-in">
        <h1>Compare months</h1>
        <p>See how your spending and categories changed across any 2–12 months.</p>
      </div>

      <section aria-labelledby="compare-period" className="panel rise-in min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="compare-period" className="flex items-center gap-2 text-base font-semibold">
            <CalendarDays size={18} aria-hidden /> Comparison period
          </h2>
          <div
            className="flex flex-wrap gap-1 rounded-xl bg-background p-1"
            role="group"
            aria-label="Period presets"
          >
            {comparisonPresets.map((count) => (
              <Button
                key={count}
                type="button"
                size="sm"
                className="min-h-11 px-2.5 sm:px-3"
                variant={preset === count && !draft ? "default" : "ghost"}
                aria-pressed={preset === count && !draft}
                onClick={() => {
                  setPreset(count);
                  setDraft(null);
                }}
              >
                {count} months
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              className="min-h-11 px-2.5 sm:px-3"
              variant={preset === "custom" || draft ? "default" : "ghost"}
              aria-expanded={draft !== null}
              aria-controls="comparison-custom"
              onClick={() => setDraft(draft ? null : monthKeys)}
            >
              Custom
            </Button>
          </div>
        </div>
        {draft && (
          <fieldset
            id="comparison-custom"
            className="mt-4 min-w-0 rounded-xl border bg-background p-3 sm:p-4"
          >
            <legend className="px-1 text-sm font-semibold">Choose 2–12 months</legend>
            <div className="grid max-h-52 gap-1 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
              {options.map((month) => (
                <label
                  key={month}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-secondary/65"
                >
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-primary"
                    checked={draft.includes(month)}
                    disabled={draft.length >= 12 && !draft.includes(month)}
                    onChange={(event) => {
                      setDraft(
                        event.target.checked
                          ? [...draft, month]
                          : draft.filter((key) => key !== month),
                      );
                    }}
                  />
                  {monthLabel(month)}
                </label>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {draft.length} selected
              </p>
              <Button
                type="button"
                className="h-11"
                disabled={!validDraft}
                onClick={() => {
                  if (!validDraft) return;
                  setCustom(validDraft);
                  setPreset("custom");
                  setDraft(null);
                }}
              >
                Apply selection
              </Button>
            </div>
          </fieldset>
        )}
        <ul aria-label="Selected months" className="mt-3 flex flex-wrap gap-1.5">
          {monthKeys.map((key) => (
            <li
              key={key}
              className="rounded-md bg-secondary/70 px-2 py-1 text-xs font-medium text-secondary-foreground"
            >
              {shortLabel(key)}
            </li>
          ))}
        </ul>
      </section>

      {isLoading ? (
        <p className="panel p-6 text-sm text-muted-foreground">Loading expenses…</p>
      ) : isError ? (
        <p className="panel p-6 text-sm text-destructive" role="alert">
          Could not load expenses for this tracker.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
            <div className="panel midnight-card subtle-lattice rise-in col-span-2 min-w-0 p-5 sm:col-span-1">
              <p className="flex items-center gap-2 text-sm font-medium text-[#dfe6ef]">
                <Wallet size={17} /> Total spending
              </p>
              <p className="numeric mt-2 break-words text-[clamp(1.75rem,4vw,2.55rem)] font-semibold leading-tight">
                {comparison.knownCount ? (
                  <AnimatedMoney minor={comparison.total} currency={tracker.currency} />
                ) : (
                  "—"
                )}
              </p>
              <p className="mt-2 text-xs text-[#dfe6ef]">
                {comparison.knownCount} of {comparison.months.length} months with records
              </p>
            </div>
            <div
              className="panel rise-in col-span-2 min-w-0 bg-secondary p-5 sm:col-span-1"
              style={{ animationDelay: "60ms" }}
            >
              <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <CircleGauge size={17} /> Monthly average
              </p>
              <p className="numeric mt-2 break-words text-2xl font-semibold">
                {comparison.average === null ? (
                  "—"
                ) : (
                  <AnimatedMoney minor={comparison.average} currency={tracker.currency} />
                )}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">Months with records</p>
            </div>
            {[
              { label: "Highest spending", point: comparison.highest, Icon: ArrowUpRight },
              { label: "Lowest spending", point: comparison.lowest, Icon: ArrowDownRight },
            ].map(({ label, point, Icon }, index) => (
              <div
                key={label}
                className="panel rise-in min-w-0 p-3.5 sm:p-5"
                style={{ animationDelay: `${110 + 55 * index}ms` }}
              >
                <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <Icon size={17} />
                  {label}
                </p>
                <p className="numeric mt-2 break-words text-2xl font-semibold">
                  {point ? <AnimatedMoney minor={point.minor} currency={tracker.currency} /> : "—"}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {point ? monthLabel(point.key) : "No recorded month"}
                </p>
              </div>
            ))}
          </div>
          {(missing > 0 || comparison.excludedCurrencyCount > 0) && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {missing > 0 &&
                "Months without records appear as gaps and are excluded from averages and consecutive changes. "}
              {comparison.excludedCurrencyCount > 0 &&
                `${comparison.excludedCurrencyCount} ${comparison.excludedCurrencyCount === 1 ? "expense uses" : "expenses use"} a currency other than ${tracker.currency} and ${comparison.excludedCurrencyCount === 1 ? "is" : "are"} excluded.`}
            </p>
          )}

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <section
              aria-labelledby="spending-trend"
              className="panel rise-in min-w-0 p-4 sm:p-6"
              style={{ animationDelay: "175ms" }}
            >
              <h2 id="spending-trend" className="text-xl font-semibold">
                Spending trend
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">Total spending by selected month</p>
              <TrendChart points={comparison.months} currency={tracker.currency} />
            </section>
            <section
              aria-labelledby="monthly-breakdown"
              className="panel rise-in min-w-0 p-4 sm:p-6"
              style={{ animationDelay: "230ms" }}
            >
              <h2 id="monthly-breakdown" className="text-xl font-semibold">
                Monthly breakdown
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Changes from the previous selected month
              </p>
              <ul
                tabIndex={comparison.months.length > 4 ? 0 : undefined}
                aria-label="Monthly totals and changes"
                className="mt-3 max-h-[15.5rem] divide-y overflow-y-auto overscroll-contain pr-1 focus-visible:ring-2 focus-visible:ring-ring sm:pr-2"
              >
                {comparison.months.map((month, index) => {
                  const change = comparison.changes[index - 1];
                  return (
                    <li
                      key={month.key}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 gap-y-1 py-2.5"
                    >
                      <p className="text-sm font-semibold">{monthLabel(month.key)}</p>
                      <p className="numeric text-right text-sm font-semibold">
                        {month.minor === null ? "—" : money(month.minor)}
                      </p>
                      <p className="col-span-2 text-xs text-muted-foreground">
                        {month.minor === null
                          ? "No records"
                          : index === 0
                            ? `${month.count} ${month.count === 1 ? "transaction" : "transactions"}`
                            : change
                              ? changeLabel(change, money)
                              : "Previous selected month has no records"}
                      </p>
                    </li>
                  );
                })}
              </ul>
              {comparison.months.length > 4 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Scroll for all {comparison.months.length} months
                </p>
              )}
            </section>
          </div>

          <section
            aria-labelledby="category-comparison"
            className="panel rise-in min-w-0 p-4 sm:p-6"
            style={{ animationDelay: "265ms" }}
          >
            <h2 id="category-comparison" className="text-xl font-semibold">
              Category comparison
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose a category to see its trend and exact monthly amounts.
            </p>
            {activeCategory ? (
              <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
                <div className="order-2 min-w-0 lg:order-1">
                  <div className="flex items-center gap-2" aria-live="polite">
                    <CategoryMark category={activeCategory.name} />
                    <p className="min-w-0 break-words font-semibold">{activeCategory.name}</p>
                  </div>
                  <TrendChart
                    points={activeCategory.points}
                    currency={tracker.currency}
                    color={categoryAppearance(activeCategory.name)[1]}
                  />
                  <details className="rounded-lg border bg-background p-2 text-sm">
                    <summary className="min-h-9 cursor-pointer rounded-md px-2 py-2 font-semibold">
                      Monthly category amounts
                    </summary>
                    <ul className="grid gap-1 px-2 pb-2 sm:grid-cols-2">
                      {activeCategory.points.map((point) => (
                        <li
                          key={point.key}
                          className="flex flex-wrap justify-between gap-x-2 rounded bg-white px-2 py-1.5 text-xs"
                        >
                          <span>{monthLabel(point.key)}</span>
                          <span className="numeric font-medium">
                            {point.minor === null ? "No records" : money(point.minor)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
                <ul className="order-1 max-h-[22rem] space-y-0.5 overflow-y-auto overscroll-contain pr-1 lg:order-2">
                  {comparison.categories.map((row) => (
                    <li key={row.name}>
                      <button
                        type="button"
                        aria-pressed={row.name === activeCategory.name}
                        onClick={() => setCategory(row.name)}
                        className="chart-legend-row flex min-h-12 w-full items-center gap-2 rounded-lg p-2 text-left transition-colors hover:bg-muted"
                      >
                        <CategoryMark category={row.name} />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap justify-between gap-x-3 text-sm font-semibold">
                            <span className="break-words">{row.name}</span>
                            <span className="numeric">{money(row.total)}</span>
                          </span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {row.change
                              ? `First to last recorded · ${changeLabel(row.change, money)}`
                              : "One month with records"}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-4 rounded-lg border bg-background p-4 text-sm text-muted-foreground">
                No category spending in these months.
              </p>
            )}
          </section>

          <ComparisonIntelligence comparison={comparison} money={money} />
        </>
      )}
    </section>
  );
}

function TrendChart({
  points,
  currency,
  color = "#14243d",
}: {
  points: { key: string; minor: number | null }[];
  currency: CurrencyCode;
  color?: string;
}) {
  const compact = useMemo(
    () =>
      new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
        style: "currency",
        currency,
        notation: "compact",
        maximumFractionDigits: 1,
      }),
    [currency],
  );
  if (points.every((point) => point.minor === null)) {
    return (
      <p className="mt-4 rounded-lg border bg-background p-4 text-sm text-muted-foreground">
        No recorded spending data for the selected months.
      </p>
    );
  }
  return (
    <div className="mt-4 h-[15rem] min-w-0 sm:h-[17rem]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ left: 0, right: 12, top: 9, bottom: 3 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis
            dataKey="key"
            tickFormatter={shortLabel}
            minTickGap={11}
            tick={{ fontSize: 11, fill: "#52637b" }}
            tickMargin={7}
          />
          <YAxis
            width={47}
            domain={[0, (max: number) => Math.max(max, 100)]}
            tickFormatter={(value: number) => compact.format(value / 100)}
            tick={{ fontSize: 11, fill: "#52637b" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{ borderRadius: 10, borderColor: "var(--border)" }}
            labelFormatter={(value) => monthLabel(String(value))}
            formatter={(value: number) => [formatMoney(value, currency), "Spending"]}
          />
          <Line
            type="linear"
            dataKey="minor"
            stroke={color}
            strokeWidth={2.5}
            connectNulls={false}
            dot={{ r: points.length > 6 ? 3 : 4, strokeWidth: 2, fill: "#fff" }}
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function ComparisonIntelligence({
  comparison,
  money,
}: {
  comparison: Comparison;
  money: (minor: number) => string;
}) {
  const {
    largestIncrease,
    largestDecrease,
    trajectory,
    increases,
    decreases,
    consistent,
    newlyAppearing,
    recurring,
  } = comparison.intelligence;
  function describe(change: SpendingChange) {
    return `${shortLabel(change.from.key)} to ${shortLabel(change.to.key)} · ${changeLabel(change, money)}.`;
  }
  const cards = [
    {
      label: "Largest spending increase",
      icon: ArrowUpRight,
      text: largestIncrease
        ? describe(largestIncrease)
        : "No increase between consecutive selected months with records.",
    },
    {
      label: "Largest spending decrease",
      icon: ArrowDownRight,
      text: largestDecrease
        ? describe(largestDecrease)
        : "No decrease between consecutive selected months with records.",
    },
    {
      label: "Most expensive month",
      icon: Wallet,
      text: comparison.highest
        ? `${monthLabel(comparison.highest.key)} · ${money(comparison.highest.minor)}.`
        : "No selected month has records.",
    },
    {
      label: "Overall spending trajectory",
      icon: Activity,
      text: trajectory
        ? `${describe(trajectory)} ${increases} increases and ${decreases} decreases between consecutive selected months with records.`
        : "At least two recorded months are needed to measure a trajectory.",
    },
    {
      label: "Consistent categories",
      icon: Layers3,
      text: consistent.length
        ? consistent
            .slice(0, 3)
            .map((item) => {
              const range = item.consistent!;
              return `${item.name}: ${money(range.low.minor)}–${money(range.high.minor)} (${range.spread ?? 0}% variation).`;
            })
            .join(" ")
        : "No category stayed within a 5% range in every selected month with complete coverage.",
    },
    {
      label: "Newly appearing categories",
      icon: ChartNoAxesCombined,
      text: newlyAppearing.length
        ? newlyAppearing
            .slice(0, 3)
            .map(
              (item) =>
                `${item.name}: ${money(item.appearance!.to.minor)} in ${shortLabel(item.appearance!.to.key)}, from zero in the previous selected month.`,
            )
            .join(" ")
        : "No category newly appeared after a recorded zero-spending month for that category.",
    },
    {
      label: "Recurring expense changes",
      icon: Repeat2,
      wide: true,
      text: recurring.length
        ? recurring
            .slice(0, 3)
            .map(({ merchant, category, change, nextRecorded }) => {
              const latest = nextRecorded ? money(change.to.minor) : "no matching charge recorded";
              return `${merchant} (${category}): ${shortLabel(change.from.key)} ${money(change.from.minor)} → ${shortLabel(change.to.key)} ${latest} (${changeLabel(change, money)}).`;
            })
            .join(" ")
        : "No change of 10% or more for a merchant and category with one charge per month in the preceding three months.",
    },
  ];

  return (
    <section
      aria-labelledby="comparison-intelligence"
      className="panel midnight-card subtle-lattice rise-in min-w-0 p-5 sm:p-7"
      style={{ animationDelay: "300ms" }}
    >
      <h2 id="comparison-intelligence" className="text-2xl font-semibold">
        What changed &amp; why it matters
      </h2>
      <p className="mt-1 text-sm text-[#dfe6ef]">Observations from your recorded transactions.</p>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ label, icon: Icon, text, wide }) => (
          <div
            key={label}
            className={`min-w-0 rounded-xl border border-white/15 bg-white/5 p-3.5 ${wide ? "sm:col-span-full" : ""}`}
          >
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Icon size={16} className="shrink-0 text-[#b8c5d6]" />
              {label}
            </h3>
            <p className="mt-1.5 break-words text-sm leading-relaxed text-[#dfe6ef]">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
