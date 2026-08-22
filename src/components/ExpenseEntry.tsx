import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Sparkles } from "lucide-react";
import { categorizeExpense } from "@/lib/ai.functions";
import { insertExpenses, type Tracker } from "@/lib/db";
import { toMinor, fromMinor } from "@/lib/money";
import { localParse, resolveCategory, ruleKeyFor } from "@/lib/categories";
import { useAuth } from "@/hooks/useAuth";
import { useCategoryMutations, useCategoryRules } from "@/hooks/useCategories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CategoryPicker } from "./CategoryPicker";

function today() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
}

type Draft = {
  amount_minor: number;
  category: string;
  merchant: string | null;
  note: string | null;
  raw_text: string;
  spent_on: string;
  uncertain: boolean;
  originalCategory: string;
};

export function ExpenseEntry({ tracker }: { tracker: Tracker }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const categorize = useServerFn(categorizeExpense);
  const { data: rules = [] } = useCategoryRules(tracker.id);
  const { rememberRule } = useCategoryMutations(tracker.id);
  const [text, setText] = useState("");
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user) return;
    setBusy(true);

    const fallback = localParse(trimmed);
    let amount = fallback.amount;
    let merchant = fallback.merchant;
    let note: string | null = fallback.note;
    let aiCategory: string | null = null;
    let aiConfident = true;

    try {
      const parsed = await categorize({ data: { text: trimmed, currency: tracker.currency } });
      if (parsed.amount > 0) amount = parsed.amount;
      merchant = parsed.merchant ?? merchant;
      note = parsed.note ?? note;
      aiCategory = parsed.category;
      aiConfident = !parsed.needs_review;
    } catch {
      // AI unavailable — we still add the expense using the local parse.
      aiCategory = null;
    }

    const resolved = resolveCategory({
      text: trimmed,
      merchant,
      aiCategory,
      aiConfident,
      rules,
    });

    setBusy(false);
    setDraft({
      amount_minor: toMinor(amount),
      category: resolved.category,
      merchant,
      note,
      raw_text: trimmed,
      spent_on: date,
      uncertain: resolved.needsConfirmation,
      originalCategory: resolved.category,
    });
  }

  async function save(current: Draft) {
    if (!user) return;
    setBusy(true);
    try {
      await insertExpenses([
        {
          tracker_id: tracker.id,
          user_id: user.id,
          spent_on: current.spent_on,
          amount_minor: current.amount_minor,
          currency: tracker.currency,
          category: current.category,
          merchant: current.merchant,
          note: current.note,
          raw_text: current.raw_text,
          needs_review: false,
          suggested_categories: [],
          source: "manual",
        },
      ]);

      if (current.category !== current.originalCategory) {
        const keyword = ruleKeyFor({ merchant: current.merchant, text: current.raw_text });
        if (keyword) await rememberRule(keyword, current.category);
      }

      setDraft(null);
      setText("");
      await queryClient.invalidateQueries({ queryKey: ["expenses", tracker.id] });
      toast.success(`Added to ${current.category}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save that expense");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel lift p-5">
      <form onSubmit={submit}>
        <Label htmlFor="expense-input" className="text-sm font-medium text-muted-foreground">
          Log an expense
        </Label>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <Input
            id="expense-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="250 zomato dinner with friends"
            className="h-12 flex-1 text-base"
            disabled={busy}
          />
          <Input
            type="date"
            aria-label="Expense date"
            value={date}
            max={today()}
            onChange={(e) => setDate(e.target.value)}
            className="h-12 sm:w-44"
          />
          <Button type="submit" className="h-12 px-6" disabled={busy || !text.trim()}>
            <Sparkles className="size-4" />
            {busy ? "Reading…" : "Add"}
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Amounts are in {tracker.currency}. Pick any past date to log an older expense.
        </p>
      </form>

      {draft && (
        <div className="pop-in mt-5 rounded-2xl border border-border bg-secondary/40 p-4 shadow-glow">
          <p className="text-sm">
            <span className="font-medium">
              {draft.merchant ?? draft.note ?? draft.raw_text}
            </span>{" "}
            · {fromMinor(draft.amount_minor).toFixed(2)} {tracker.currency} · {draft.spent_on}
          </p>
          <p className="mt-2 text-sm">
            {draft.uncertain ? (
              <>
                Not fully sure — suggested category:{" "}
                <span className="font-semibold">{draft.category}</span>. Is this correct?
              </>
            ) : (
              <>
                Categorized as: <span className="font-semibold">{draft.category}</span>
              </>
            )}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={busy} onClick={() => save(draft)}>
              <Check className="size-4" /> Correct — save
            </Button>
            <div className="w-56">
              <CategoryPicker
                trackerId={tracker.id}
                value={draft.category}
                onChange={(category) => setDraft({ ...draft, category })}
              />
            </div>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDraft(null)}>
              Discard
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Changing the category saves it as a preference for similar expenses later.
          </p>
        </div>
      )}
    </section>
  );
}
