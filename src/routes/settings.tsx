import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { useTracker } from "@/hooks/useTracker";
import { useAuth } from "@/hooks/useAuth";
import { updateBudget } from "@/lib/db";
import { formatMoney, toMinor } from "@/lib/money";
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

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <div className="panel p-6">
        <h2 className="text-lg font-semibold">Monthly budget or salary</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Optional. Leave it empty and the savings section stays hidden entirely — it is never shown
          as zero.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="grid flex-1 gap-2">
            <Label htmlFor="budget">Amount ({tracker.currency})</Label>
            <Input
              id="budget"
              inputMode="decimal"
              value={value}
              placeholder="e.g. 60000"
              onChange={(event) => setBudget(event.target.value)}
            />
          </div>
          <Button onClick={() => save(value.trim() ? toMinor(value) : null)} disabled={busy}>
            Save
          </Button>
          {tracker.monthly_budget_minor != null && (
            <Button variant="ghost" onClick={() => save(null)} disabled={busy}>
              Clear
            </Button>
          )}
        </div>
        {tracker.monthly_budget_minor != null && (
          <p className="numeric mt-3 text-sm text-muted-foreground">
            Current: {formatMoney(tracker.monthly_budget_minor, tracker.currency)} per month
          </p>
        )}
      </div>

      <div className="panel p-6">
        <h2 className="text-lg font-semibold">Tracker</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {tracker.name} · {tracker.currency}. Currency is fixed for this tracker; multi-tracker
          support is already in the data model for a future release.
        </p>
      </div>
    </section>
  );
}
