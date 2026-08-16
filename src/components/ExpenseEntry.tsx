import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { categorizeExpense } from "@/lib/ai.functions";
import { insertExpenses, type Tracker } from "@/lib/db";
import { toMinor } from "@/lib/money";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ExpenseEntry({ tracker }: { tracker: Tracker }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const categorize = useServerFn(categorizeExpense);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user) return;
    setBusy(true);
    try {
      const parsed = await categorize({ data: { text: trimmed, currency: tracker.currency } });
      await insertExpenses([
        {
          tracker_id: tracker.id,
          user_id: user.id,
          spent_on: new Date().toISOString().slice(0, 10),
          amount_minor: toMinor(parsed.amount),
          currency: tracker.currency,
          category: parsed.category,
          merchant: parsed.merchant,
          note: parsed.note,
          raw_text: trimmed,
          needs_review: parsed.needs_review,
          suggested_categories: parsed.suggested_categories,
          source: "manual",
        },
      ]);
      setText("");
      await queryClient.invalidateQueries({ queryKey: ["expenses", tracker.id] });
      toast.success(
        parsed.needs_review ? "Logged — confirm the category below" : `Logged as ${parsed.category}`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not log that expense");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel p-5">
      <label htmlFor="expense-input" className="text-sm font-medium text-muted-foreground">
        Log an expense
      </label>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
        <Input
          id="expense-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="250 zomato dinner with friends"
          className="h-12 text-base"
          disabled={busy}
        />
        <Button type="submit" className="h-12 px-6" disabled={busy || !text.trim()}>
          <Sparkles className="size-4" />
          {busy ? "Reading…" : "Add"}
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        One expense per line. Amounts are in {tracker.currency}.
      </p>
    </form>
  );
}
