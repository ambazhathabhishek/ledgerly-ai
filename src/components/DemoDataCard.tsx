import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteDemoExpenses, insertExpenses, type Tracker } from "@/lib/db";
import { toMinor } from "@/lib/money";
import { buildSampleExpenses } from "@/lib/sample-data";
import { localDate } from "@/lib/transaction-input";
import { useAuth } from "@/hooks/useAuth";
import { useExpenses } from "@/hooks/useTracker";

export function DemoDataCard({ tracker }: { tracker: Tracker }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data } = useExpenses(tracker.id);
  const [busy, setBusy] = useState(false);
  const hasDemo = data?.some((row) => row.source === "demo") ?? false;

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["expenses", tracker.id] });
  }

  async function load() {
    if (!user || busy) return;
    setBusy(true);
    try {
      const rows = buildSampleExpenses(tracker.currency, localDate());
      await insertExpenses(
        rows.map((r) => ({
          tracker_id: tracker.id,
          user_id: user.id,
          spent_on: r.spent_on,
          amount_minor: toMinor(r.amount),
          currency: tracker.currency,
          category: r.category,
          merchant: r.merchant,
          note: r.note,
          raw_text: `${r.merchant} ${r.note}`,
          source: "demo",
        })),
      );
      await refresh();
      toast.success(`Loaded ${rows.length} demo expenses across 7 months`, {
        description: "Explore the month-to-month comparison and monthly insights now.",
        duration: 10000,
        action: { label: "Compare months", onClick: () => void navigate({ to: "/compare" }) },
        cancel: { label: "Insights", onClick: () => void navigate({ to: "/insights" }) },
      });
    } catch {
      toast.error("Could not load the demo data. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    if (busy) return;
    setBusy(true);
    try {
      await deleteDemoExpenses(tracker.id);
      await refresh();
      toast.success("Demo data cleared", { description: "Your own expenses were kept." });
    } catch {
      toast.error("Could not clear the demo data. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel lift rise-in flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-semibold">
          <Sparkles size={16} className="shrink-0 text-primary" /> Just looking around?
        </p>
        <p className="text-sm text-muted-foreground">
          Fill the tracker with six months of realistic expenses and jump straight into Compare and
          Insights.
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        {!hasDemo && (
          <Button onClick={() => void load()} disabled={busy || !user}>
            {busy ? "Working…" : "Load demo data"}
          </Button>
        )}
        {hasDemo && (
          <Button variant="outline" onClick={() => void clear()} disabled={busy}>
            <Trash2 size={16} /> Clear demo data
          </Button>
        )}
      </div>
    </div>
  );
}
