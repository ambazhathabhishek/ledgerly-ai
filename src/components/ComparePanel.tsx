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
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { Tracker } from "@/lib/db";
import { useExpenses } from "@/hooks/useTracker";
import { calculateMonthSummary } from "@/lib/insights";
import { formatMoney, monthKey, monthLabel, percentOf, previousMonthKey } from "@/lib/money";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AnimatedCount, AnimatedMoney, AnimatedPercent } from "@/components/AnimatedNumber";

function change(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : 100;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function ComparePanel({ tracker }: { tracker: Tracker }) {
  const { data: expenses = [], isLoading } = useExpenses(tracker.id);
  const current = monthKey(new Date());
  const [left, setLeft] = useState(previousMonthKey(current));
  const [right, setRight] = useState(current);

  const months = useMemo(() => {
    const keys = new Set(expenses.map((e) => e.month_key));
    keys.add(current);
    keys.add(previousMonthKey(current));
    return [...keys].sort().reverse();
  }, [expenses, current]);

  const summaryFor = (key: string) =>
    calculateMonthSummary({
      monthKey: key,
      currency: tracker.currency,
      expenses: expenses
        .filter((e) => e.month_key === key)
        .map((e) => ({
          amount_minor: e.amount_minor,
          category: e.category,
          merchant: e.merchant,
        })),
      budgetMinor: tracker.monthly_budget_minor,
    });

  const a = useMemo(() => summaryFor(left), [expenses, left, tracker]);
  const b = useMemo(() => summaryFor(right), [expenses, right, tracker]);

  const bothHaveData = a.transaction_count > 0 && b.transaction_count > 0;

  const rows = useMemo(() => {
    const names = new Set([
      ...a.category_breakdown.map((c) => c.category),
      ...b.category_breakdown.map((c) => c.category),
    ]);
    return [...names]
      .map((category) => {
        const av = a.category_breakdown.find((c) => c.category === category)?.total_minor ?? 0;
        const bv = b.category_breakdown.find((c) => c.category === category)?.total_minor ?? 0;
        return {
          category,
          left: av,
          right: bv,
          diff: bv - av,
          percent: av === 0 || bv === 0 ? null : change(bv, av),
          comparable: av > 0 && bv > 0,
        };
      })
      .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
  }, [a, b]);

  const chartData = rows.slice(0, 8).map((row) => ({
    category: row.category,
    [monthLabel(left)]: row.left / 100,
    [monthLabel(right)]: row.right / 100,
  }));

  const totalPercent = bothHaveData ? change(b.total_spent_minor, a.total_spent_minor) : null;

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Compare months</h1>

      <div className="panel lift flex flex-wrap items-center gap-3 p-4">
        <Select value={left} onValueChange={setLeft}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((m) => (
              <SelectItem key={m} value={m}>
                {monthLabel(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">vs</span>
        <Select value={right} onValueChange={setRight}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((m) => (
              <SelectItem key={m} value={m}>
                {monthLabel(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : a.transaction_count === 0 && b.transaction_count === 0 ? (
        <div className="panel p-8 text-center text-sm text-muted-foreground">
          No expenses recorded for {monthLabel(left)} or {monthLabel(right)}.
        </div>
      ) : (
        <>
          <div key={`${left}-${right}`} className="grid gap-4 sm:grid-cols-3">
            <div className="panel lift rise-in p-5">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {monthLabel(left)}
              </p>
              <p className="numeric mt-2 text-3xl">
                <AnimatedMoney minor={a.total_spent_minor} currency={tracker.currency} />
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                <AnimatedCount value={a.transaction_count} /> transactions
              </p>
            </div>
            <div className="panel lift rise-in p-5" style={{ animationDelay: "80ms" }}>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {monthLabel(right)}
              </p>
              <p className="numeric mt-2 text-3xl">
                <AnimatedMoney minor={b.total_spent_minor} currency={tracker.currency} />
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                <AnimatedCount value={b.transaction_count} /> transactions
              </p>
            </div>
            <div className="panel lift rise-in p-5" style={{ animationDelay: "160ms" }}>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Difference</p>
              {bothHaveData ? (
                <>
                  <p
                    className={`numeric mt-2 flex items-center gap-2 text-3xl ${
                      (totalPercent ?? 0) > 0 ? "text-destructive" : "text-success"
                    }`}
                  >
                    {(totalPercent ?? 0) > 0 ? (
                      <ArrowUpRight className="size-6" />
                    ) : (
                      <ArrowDownRight className="size-6" />
                    )}
                    <AnimatedPercent value={Math.abs(totalPercent ?? 0)} />
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatMoney(
                      Math.abs(b.total_spent_minor - a.total_spent_minor),
                      tracker.currency,
                    )}{" "}
                    {b.total_spent_minor >= a.total_spent_minor ? "more" : "less"}
                  </p>
                </>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                  Not enough data in both months to compare.
                </p>
              )}
            </div>
          </div>

          <div className="panel lift rise-in p-5" style={{ animationDelay: "220ms" }}>
            <h2 className="text-lg font-semibold">Category by category</h2>
            <div className="mt-4 h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} key={`${left}-${right}`}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} interval={0} angle={-20} dy={10} height={60} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    cursor={{ fill: "var(--color-secondary)", opacity: 0.6 }}
                    contentStyle={{
                      background: "var(--color-popover)",
                      border: "1px solid var(--color-border)",
                      borderRadius: "0.75rem",
                      color: "var(--color-popover-foreground)",
                    }}
                    formatter={(value: number) =>
                      formatMoney(Math.round(value * 100), tracker.currency)
                    }
                  />
                  <Legend />
                  <Bar
                    dataKey={monthLabel(left)}
                    fill="var(--color-chart-1)"
                    radius={[6, 6, 0, 0]}
                    animationDuration={700}
                  />
                  <Bar
                    dataKey={monthLabel(right)}
                    fill="var(--color-chart-2)"
                    radius={[6, 6, 0, 0]}
                    animationDuration={700}
                    animationBegin={120}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <ul className="mt-5 space-y-2 text-sm">
              {rows.map((row) => (
                <li
                  key={row.category}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-b border-border/70 px-2 pb-2 pt-1 transition-colors hover:bg-secondary/60 last:border-0"
                >
                  <span className="font-medium">{row.category}</span>
                  <span className="numeric text-muted-foreground">
                    {formatMoney(row.left, tracker.currency)} →{" "}
                    {formatMoney(row.right, tracker.currency)}
                  </span>
                  <span
                    className={`numeric flex w-24 items-center justify-end gap-1 ${
                      !row.comparable
                        ? "text-muted-foreground"
                        : row.diff > 0
                          ? "text-destructive"
                          : row.diff < 0
                            ? "text-success"
                            : "text-muted-foreground"
                    }`}
                  >
                    {!row.comparable ? (
                      <>
                        <Minus className="size-3.5" /> n/a
                      </>
                    ) : row.diff > 0 ? (
                      <>
                        <ArrowUpRight className="size-3.5" />
                        {Math.abs(row.percent ?? 0)}%
                      </>
                    ) : row.diff < 0 ? (
                      <>
                        <ArrowDownRight className="size-3.5" />
                        {Math.abs(row.percent ?? 0)}%
                      </>
                    ) : (
                      <>0%</>
                    )}
                  </span>
                </li>
              ))}
            </ul>

            {bothHaveData && (
              <p className="mt-4 text-xs text-muted-foreground">
                {monthLabel(right)} accounts for{" "}
                {percentOf(b.total_spent_minor, a.total_spent_minor + b.total_spent_minor)}% of the
                combined spend across both months.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
