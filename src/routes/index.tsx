import { ArrowUpRight, CalendarDays } from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { LandingHero } from "@/components/LandingHero";
import { DemoDataCard } from "@/components/DemoDataCard";
import { ExpenseEntry } from "@/components/ExpenseEntry";
import { ExpenseLog } from "@/components/ExpenseLog";
import { AnimatedMoney } from "@/components/AnimatedNumber";
import { monthLabel } from "@/lib/money";
import { localDate } from "@/lib/transaction-input";
import type { Tracker } from "@/lib/db";
import { useExpenses, useTracker } from "@/hooks/useTracker";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ledgerly — Log expenses in plain language" },
      {
        name: "description",
        content:
          "Type an expense the way you'd say it and let AI categorize it. Search, filter and export your log.",
      },
      { property: "og:title", content: "Ledgerly — Log expenses in plain language" },
      {
        property: "og:description",
        content: "Plain-language expense logging with AI categorization and monthly insights.",
      },
    ],
  }),
  component: LogPage,
});

function LogPage() {
  return (
    <AppShell>
      <LogContent />
    </AppShell>
  );
}

function LogContent() {
  const { data: tracker } = useTracker();
  if (!tracker) return null;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
      <div className="space-y-6 py-1 lg:pb-3">
        <LandingHero />
        <DemoDataCard tracker={tracker} />
      </div>
      <div className="order-3 min-w-0 lg:order-0 lg:col-start-2 lg:row-span-2">
        <MonthCard tracker={tracker} />
      </div>
      <div className="min-w-0 lg:col-start-1">
        <ExpenseEntry tracker={tracker} />
      </div>
      <div className="order-4 min-w-0 lg:order-0 lg:col-span-2">
        <ExpenseLog tracker={tracker} />
      </div>
    </div>
  );
}

function MonthCard({ tracker }: { tracker: Tracker }) {
  const { data, isError } = useExpenses(tracker.id);
  const month = localDate().slice(0, 7);
  const expenses = data?.filter((row) => row.spent_on.startsWith(month));
  const buckets = [0, 0, 0, 0, 0];
  for (const row of expenses ?? []) {
    const index = Math.floor((Number(row.spent_on.slice(8, 10)) - 1) / 7);
    if (buckets[index] !== undefined) buckets[index] += row.amount_minor;
  }
  const total = buckets.reduce((sum, amount) => sum + amount, 0);
  const max = Math.max(1, ...buckets);

  return (
    <aside
      className="panel midnight-card subtle-lattice rise-in p-5 sm:p-7"
      style={{ animationDelay: "115ms" }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm text-[#b8c5d6]">
          <CalendarDays size={16} /> {monthLabel(month)}
        </div>
        <Link
          to="/insights"
          aria-label="See monthly insights"
          className="grid size-11 place-items-center rounded-lg border border-white/25 transition-colors hover:bg-white/15"
        >
          <ArrowUpRight size={18} />
        </Link>
      </div>
      <h2 className="mt-5 text-sm font-medium text-[#dfe6ef]">Spent this month</h2>
      <p className="numeric mt-1 break-words text-[clamp(2rem,4.1vw,3.7rem)] font-semibold leading-tight">
        {expenses ? <AnimatedMoney minor={total} currency={tracker.currency} /> : "—"}
      </p>
      <div className="mt-5 flex h-19 items-end gap-2" aria-hidden="true">
        {buckets.map((amount, index) => (
          <div key={index} className="flex h-full flex-1 items-end rounded-md bg-white/8">
            <div
              className="w-full rounded-md bg-[#b8c5d6] transition-[height] duration-500"
              style={{
                height: `${amount ? Math.max(6, (amount / max) * 100) : 3}%`,
                opacity: 0.45 + index * 0.12,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-4 flex justify-between gap-2 border-t border-white/15 pt-3 text-xs text-[#dfe6ef]">
        <span>Spending by week</span>
        <span>
          {isError ? "Unavailable" : expenses ? `${expenses.length} transactions` : "Loading…"}
        </span>
      </div>
    </aside>
  );
}
