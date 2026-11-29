import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, CalendarDays, Minus } from "lucide-react";
import type { Tracker } from "@/lib/db";
import { useExpenses } from "@/hooks/useTracker";
import { useReducedMotion } from "@/hooks/useCountUp";
import { calculateMonthOverMonth, calculateMonthSummary } from "@/lib/insights";
import { formatMoney, monthLabel, previousMonthKey } from "@/lib/money";
import { localDate } from "@/lib/transaction-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AnimatedCount, AnimatedMoney, AnimatedPercent } from "@/components/AnimatedNumber";
import { CategoryMark } from "@/components/CategoryMark";

export function ComparePanel({ tracker }: { tracker: Tracker }) {
  const { data: expenses, isLoading, isError } = useExpenses(tracker.id);
  const current = localDate().slice(0, 7);
  const [left, setLeft] = useState(previousMonthKey(current));
  const [right, setRight] = useState(current);
  const reducedMotion = useReducedMotion();
  const money = (minor: number) => formatMoney(minor, tracker.currency);

  const months = useMemo(() => {
    const keys = new Set(expenses?.map((e) => e.spent_on.slice(0, 7)));
    keys.add(current);
    keys.add(previousMonthKey(current));
    return [...keys].sort().reverse();
  }, [expenses, current]);

  const [a, b] = [left, right].map((month) =>
    calculateMonthSummary({
      monthKey: month,
      currency: tracker.currency,
      expenses: expenses?.filter((e) => e.spent_on.startsWith(month)) ?? [],
    }),
  ) as [ReturnType<typeof calculateMonthSummary>, ReturnType<typeof calculateMonthSummary>];

  const totalsByCategory = new Map<string, { category: string; left: number; right: number }>();
  for (const category of a.category_breakdown) {
    totalsByCategory.set(category.category, {
      category: category.category,
      left: category.total_minor,
      right: 0,
    });
  }
  for (const category of b.category_breakdown) {
    const previous = totalsByCategory.get(category.category)?.left ?? 0;
    totalsByCategory.set(category.category, {
      category: category.category,
      left: previous,
      right: category.total_minor,
    });
  }
  const rows = [...totalsByCategory.values()].sort(
    (x, y) => Math.abs(y.right - y.left) - Math.abs(x.right - x.left),
  );
  const chartData = rows.slice(0, 8);
  const change = b.total_spent_minor - a.total_spent_minor;
  const percent = calculateMonthOverMonth(
    b.total_spent_minor,
    a.total_spent_minor,
  ).percent_change_total;
  const ChangeIcon = change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : Minus;

  return (
    <section className="space-y-5">
      <div className="page-heading rise-in">
        <h1>Compare months</h1>
        <p>Compare any two months and see which categories drove the change.</p>
      </div>
      <div className="panel rise-in grid gap-3 p-4 sm:grid-cols-2 lg:max-w-2xl">
        {[
          { label: "Baseline month", value: left, update: setLeft },
          { label: "Comparison month", value: right, update: setRight },
        ].map((selector) => (
          <div key={selector.label} className="min-w-0">
            <p className="mb-1.5 text-sm font-medium">{selector.label}</p>
            <Select value={selector.value} onValueChange={selector.update}>
              <SelectTrigger aria-label={selector.label} className="h-11 w-full">
                <CalendarDays size={16} aria-hidden />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {months.map((month) => (
                  <SelectItem key={month} value={month}>
                    {monthLabel(month)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
      </div>

      {isLoading ? (
        <p className="panel p-6 text-sm text-muted-foreground">Loading expenses…</p>
      ) : isError ? (
        <p className="panel p-6 text-sm text-destructive" role="alert">
          Could not load expenses for this tracker.
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr]">
            {[a, b].map((month, index) => (
              <div
                key={index}
                className={`panel rise-in min-w-0 p-5 ${index ? "bg-[#dfe6ef]" : ""}`}
                style={{ animationDelay: `${60 + index * 70}ms` }}
              >
                <p className="text-sm font-medium text-muted-foreground">
                  {monthLabel(month.month_key)}
                </p>
                <p className="numeric mt-2 break-words text-3xl font-semibold">
                  <AnimatedMoney minor={month.total_spent_minor} currency={tracker.currency} />
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  <AnimatedCount value={month.transaction_count} /> transactions
                </p>
              </div>
            ))}
            <div
              className="panel midnight-card subtle-lattice rise-in min-w-0 p-5 sm:col-span-2 lg:col-span-1"
              style={{ animationDelay: "190ms" }}
            >
              <p className="flex items-center gap-2 text-sm font-medium text-[#dfe6ef]">
                <ChangeIcon size={17} /> Spending difference
              </p>
              <p className="numeric mt-2 break-words text-3xl font-semibold">
                <AnimatedMoney minor={Math.abs(change)} currency={tracker.currency} />
              </p>
              <p className="mt-2 text-sm text-[#dfe6ef]">
                {change === 0 ? (
                  "No change"
                ) : (
                  <>
                    {change > 0 ? "Increased" : "Decreased"}
                    {" · "}
                    {percent === undefined ? (
                      "New spending"
                    ) : (
                      <>
                        {percent > 0 ? "+" : percent < 0 ? "−" : ""}
                        <AnimatedPercent value={Math.abs(percent)} />
                      </>
                    )}
                  </>
                )}
              </p>
            </div>
          </div>

          {rows.length ? (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              <div className="panel rise-in min-w-0 p-5 sm:p-6" style={{ animationDelay: "225ms" }}>
                <h2 className="text-xl font-semibold">Spending by category</h2>
                <div className="mt-4" style={{ height: Math.max(265, chartData.length * 41 + 58) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ left: 0, right: 12, top: 6 }}
                    >
                      <CartesianGrid
                        horizontal={false}
                        strokeDasharray="3 3"
                        stroke="var(--border)"
                      />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={96}
                        tick={{ fontSize: 11, fill: "#52637b" }}
                      />
                      <XAxis
                        type="number"
                        tickFormatter={(minor: number) => money(minor).replace(/\.00$/, "")}
                        tick={{ fontSize: 11, fill: "#52637b" }}
                        minTickGap={20}
                      />
                      <Tooltip
                        cursor={{ fill: "var(--muted)" }}
                        contentStyle={{ borderRadius: 10, borderColor: "var(--border)" }}
                        formatter={(value: number) => money(value)}
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        dataKey="left"
                        name={monthLabel(left)}
                        fill="#667d9e"
                        radius={[0, 4, 4, 0]}
                        isAnimationActive={!reducedMotion}
                        animationDuration={600}
                      />
                      <Bar
                        dataKey="right"
                        name={monthLabel(right)}
                        fill="#14243d"
                        radius={[0, 4, 4, 0]}
                        isAnimationActive={!reducedMotion}
                        animationDuration={600}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="panel rise-in min-w-0 p-5 sm:p-6" style={{ animationDelay: "265ms" }}>
                <h2 className="text-xl font-semibold">Category changes</h2>
                <ul className="mt-3 divide-y">
                  {rows.map((row) => {
                    const difference = row.right - row.left;
                    const percentage = calculateMonthOverMonth(
                      row.right,
                      row.left,
                    ).percent_change_total;
                    return (
                      <li
                        key={row.category}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <CategoryMark category={row.category} />
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold">{row.category}</p>
                            <p className="numeric text-xs text-muted-foreground">
                              {money(row.left)} → {money(row.right)}
                            </p>
                          </div>
                        </div>
                        <span className="rounded-md bg-muted px-2 py-1 text-xs font-semibold text-[#405670]">
                          {percentage === undefined
                            ? "New spending"
                            : difference === 0
                              ? "No change"
                              : `${difference > 0 ? "+" : "−"}${Math.abs(percentage)}% · ${difference > 0 ? "Increased" : "Decreased"}`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          ) : (
            <p className="panel p-6 text-sm text-muted-foreground">
              Neither selected month has recorded expenses.
            </p>
          )}
        </>
      )}
    </section>
  );
}
