import { Tags, Wallet, Landmark } from "lucide-react";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { useTracker } from "@/hooks/useTracker";
import { useAuth } from "@/hooks/useAuth";
import { updateBudget } from "@/lib/db";
import { CURRENCIES, formatMoney } from "@/lib/money";
import { parseAmountMinor } from "@/lib/transaction-input";
import { useCategoryMutations, useCategoryRules, useCustomCategories } from "@/hooks/useCategories";
import { CategoryPicker } from "@/components/CategoryPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Budget and tracker settings — Ledgerly" },
      {
        name: "description",
        content:
          "Set an optional monthly budget or salary figure to unlock savings tracking in your insights.",
      },
      { property: "og:title", content: "Budget and tracker settings — Ledgerly" },
      {
        property: "og:description",
        content: "Optional monthly budget powers the savings card on the insights screen.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  return (
    <AppShell>
      <SettingsContent />
    </AppShell>
  );
}

function SettingsContent() {
  const { data: tracker } = useTracker();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: rules = [] } = useCategoryRules(tracker?.id);
  const { data: categories = [] } = useCustomCategories(tracker?.id);
  const { createCategory, rememberRule } = useCategoryMutations(tracker?.id);
  const [newCategory, setNewCategory] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [budget, setBudget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!tracker) return null;

  const value =
    budget ??
    (tracker.monthly_budget_minor != null ? (tracker.monthly_budget_minor / 100).toFixed(2) : "");

  async function save(next: number | null) {
    if (!tracker) return;
    setBusy(true);
    try {
      await updateBudget(tracker.id, next);
      await queryClient.invalidateQueries({ queryKey: ["tracker", user?.id] });
      toast.success(next == null ? "Budget cleared" : "Budget saved");
      setBudget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  const amount = value.trim() ? parseAmountMinor(value, tracker.currency) : null;
  const invalid = Boolean(value.trim()) && (amount === null || amount <= 0);

  return (
    <section className="space-y-5">
      <div className="page-heading rise-in">
        <h1>Settings</h1>
        <p>Manage your tracker, monthly budget and categorization preferences.</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="panel rise-in min-w-0 p-5 sm:p-7">
          <div className="flex items-center gap-3">
            <span className="section-icon">
              <Wallet size={19} />
            </span>
            <div>
              <h2 className="text-xl font-semibold">Monthly budget</h2>
              <p className="text-sm text-muted-foreground">
                Set a monthly limit to track progress in Insights.
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-end gap-2">
            <div className="grid min-w-[10rem] flex-1 gap-2">
              <Label htmlFor="budget">Amount ({tracker.currency})</Label>
              <Input
                id="budget"
                inputMode="decimal"
                value={value}
                className="h-11"
                aria-invalid={invalid}
                onChange={(event) => setBudget(event.target.value)}
              />
            </div>
            <Button onClick={() => save(amount)} disabled={busy || invalid} className="h-11">
              Save budget
            </Button>
            {tracker.monthly_budget_minor != null && (
              <Button variant="ghost" onClick={() => save(null)} disabled={busy} className="h-11">
                Clear
              </Button>
            )}
          </div>
          {invalid && (
            <p className="mt-2 text-sm text-destructive">
              Enter a positive amount in {tracker.currency}.
            </p>
          )}
          {tracker.monthly_budget_minor != null && (
            <p className="numeric mt-3 text-sm text-muted-foreground">
              Current budget {formatMoney(tracker.monthly_budget_minor, tracker.currency)} per month
            </p>
          )}
        </div>
        <div
          className="panel midnight-card subtle-lattice rise-in min-w-0 p-5 sm:p-7"
          style={{ animationDelay: "70ms" }}
        >
          <Landmark size={21} className="text-[#b8c5d6]" />
          <h2 className="mt-3 text-xl font-semibold">{tracker.name}</h2>
          <p className="mt-1 text-sm text-[#dfe6ef]">Tracker currency</p>
          <p className="mt-2 font-semibold">
            {tracker.currency} · {CURRENCIES.find(({ code }) => code === tracker.currency)?.label}
          </p>
          <p className="mt-2 text-xs text-[#dfe6ef]">
            Currency is fixed once a tracker is created.
          </p>
        </div>
        <div className="panel rise-in min-w-0 p-5 sm:p-7" style={{ animationDelay: "115ms" }}>
          <div className="flex items-center gap-3">
            <span className="section-icon">
              <Tags size={19} />
            </span>
            <div>
              <h2 className="text-xl font-semibold">Custom categories</h2>
              <p className="text-sm text-muted-foreground">
                Add categories alongside the defaults.
              </p>
            </div>
          </div>
          <form
            className="mt-5 flex flex-wrap items-end gap-2"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!newCategory.trim() || savingCategory) return;
              setSavingCategory(true);
              try {
                await createCategory(newCategory.trim());
                setNewCategory("");
                toast.success("Category saved");
              } catch {
                toast.error("Could not save category");
              } finally {
                setSavingCategory(false);
              }
            }}
          >
            <div className="grid min-w-[10rem] flex-1 gap-2">
              <Label htmlFor="settings-category">Category name</Label>
              <Input
                id="settings-category"
                className="h-11"
                value={newCategory}
                onChange={(event) => setNewCategory(event.target.value)}
              />
            </div>
            <Button
              variant="outline"
              className="h-11"
              disabled={!newCategory.trim() || savingCategory}
            >
              Add category
            </Button>
          </form>
          {categories.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {categories.map((category) => (
                <li
                  key={category}
                  className="max-w-full break-words rounded-lg bg-secondary px-3 py-1.5 text-sm"
                >
                  {category}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="panel rise-in min-w-0 p-5 sm:p-7" style={{ animationDelay: "160ms" }}>
          <h2 className="text-xl font-semibold">Merchant rules</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            When you change a suggested category, Ledgerly remembers it for similar expenses.
          </p>
          {rules.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No merchant rules yet.</p>
          ) : (
            <ul className="mt-3 divide-y">
              {rules.map((rule) => (
                <li
                  key={rule.id}
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-2 py-2"
                >
                  <span className="break-words text-sm font-medium">{rule.keyword}</span>
                  <CategoryPicker
                    trackerId={tracker.id}
                    value={rule.category}
                    label={`Category for ${rule.keyword}`}
                    onChange={async (category) => {
                      try {
                        await rememberRule(rule.keyword, category);
                        toast.success("Merchant rule updated");
                      } catch {
                        toast.error("Could not update merchant rule");
                      }
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
