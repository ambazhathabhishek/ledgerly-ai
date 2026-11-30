import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowRight, CalendarDays, Check, Plus, Sparkles } from "lucide-react";
import { categorizeExpense } from "@/lib/ai.functions";
import { insertExpenses, type Tracker } from "@/lib/db";
import { formatMoney, fromMinor } from "@/lib/money";
import { localDate, parseAmountMinor, parseStatementDate } from "@/lib/transaction-input";
import { localParse, resolveCategory, ruleKeyFor } from "@/lib/categories";
import { useAuth } from "@/hooks/useAuth";
import { useCategoryMutations, useCategoryRules } from "@/hooks/useCategories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CategoryPicker } from "./CategoryPicker";

type Draft = {
  amount: string;
  message: string | null;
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
  const [date, setDate] = useState(localDate);
  const [dateExplicit, setDateExplicit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user) return;
    setBusy(true);

    const fallback = localParse(trimmed, tracker.currency);
    let amountMinor = fallback.amountMinor;
    let merchant = fallback.merchant;
    let note: string | null = fallback.note;
    let aiCategory: string | null = null;
    let aiConfident = true;

    try {
      const signal = AbortSignal.timeout(5500);
      const parsed = await categorize({
        data: { text: trimmed, currency: tracker.currency },
        signal,
      });
      if (
        !fallback.hasAmount &&
        !fallback.currencyMismatch &&
        parsed.currency === tracker.currency
      ) {
        amountMinor = parseAmountMinor(parsed.amount, tracker.currency);
      }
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

    const statedDate = trimmed.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const spentOn = dateExplicit
      ? date
      : statedDate
        ? (parseStatementDate(statedDate) ?? "")
        : /\byesterday\b/i.test(trimmed)
          ? localDate(yesterday)
          : date;

    setBusy(false);
    setDraft({
      amount:
        !fallback.currencyMismatch && amountMinor !== null && amountMinor > 0
          ? fromMinor(amountMinor).toFixed(2)
          : "",
      message: fallback.currencyMismatch
        ? `The description uses a different currency. Enter the actual amount in ${tracker.currency} to continue.`
        : amountMinor === null || amountMinor <= 0
          ? "Enter a positive amount to confirm this expense."
          : null,
      category: resolved.category,
      merchant,
      note,
      raw_text: trimmed,
      spent_on: spentOn,
      uncertain: resolved.needsConfirmation,
      originalCategory: resolved.category,
    });
  }

  async function save(current: Draft) {
    const amountMinor = parseAmountMinor(current.amount, tracker.currency);
    if (
      !user ||
      !amountMinor ||
      amountMinor < 0 ||
      !parseStatementDate(current.spent_on) ||
      current.spent_on > localDate()
    )
      return;
    setBusy(true);
    try {
      await insertExpenses([
        {
          tracker_id: tracker.id,
          user_id: user.id,
          spent_on: current.spent_on,
          amount_minor: amountMinor,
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

      setDraft(null);
      setText("");
      if (current.category !== current.originalCategory) {
        const keyword = ruleKeyFor({ merchant: current.merchant, text: current.raw_text });
        if (keyword) {
          try {
            await rememberRule(keyword, current.category);
          } catch {
            toast.error("Expense saved. The merchant rule could not be saved.");
          }
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["expenses", tracker.id] });
      toast.success(`Added to ${current.category}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save that expense");
    } finally {
      setBusy(false);
    }
  }

  const reviewMinor = draft ? parseAmountMinor(draft.amount, tracker.currency) : null;
  const validDraft =
    draft &&
    reviewMinor &&
    reviewMinor > 0 &&
    parseStatementDate(draft.spent_on) &&
    draft.spent_on <= localDate();

  return (
    <section id="log-expense" className="panel rise-in min-w-0 scroll-mt-28 p-5 sm:p-7">
      <div className="mb-5 flex items-center gap-3">
        <span className="section-icon">
          <Plus size={19} />
        </span>
        <div>
          <h2 className="text-xl font-semibold">Log an expense</h2>
          <p className="text-sm text-muted-foreground">
            Describe a purchase and review the details.
          </p>
        </div>
      </div>
      <form onSubmit={submit}>
        <Label htmlFor="expense-input">What did you spend?</Label>
        <Input
          id="expense-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            tracker.currency === "EUR"
              ? "Spent €45.50 on groceries at Carrefour yesterday."
              : tracker.currency === "INR"
                ? "Spent ₹450 on groceries yesterday."
                : "Spent $45.50 on groceries yesterday."
          }
          className="mt-2 h-13 text-base"
          disabled={busy}
        />
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <Label htmlFor="expense-date" className="flex items-center gap-1.5">
                <CalendarDays size={14} /> Date
              </Label>
              <Input
                id="expense-date"
                type="date"
                value={date}
                max={localDate()}
                onChange={(e) => {
                  setDate(e.target.value);
                  setDateExplicit(true);
                }}
                className="mt-2 h-11"
                required
              />
            </div>
            <div>
              <span className="text-sm font-medium">Currency</span>
              <span className="mt-1.5 flex h-11 items-center rounded-lg bg-secondary px-3.5 text-sm font-semibold">
                {tracker.currency}
              </span>
            </div>
          </div>
          <Button
            type="submit"
            className="h-11 w-full px-5 sm:w-auto"
            disabled={busy || !text.trim()}
          >
            <Sparkles className="size-4" />
            {busy && !draft ? "Reading…" : "Review expense"}
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </form>

      {draft && (
        <div className="rise-in mt-6 rounded-xl border border-border bg-background p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Confirm transaction</h3>
            {reviewMinor !== null && reviewMinor > 0 && (
              <span className="numeric text-xl font-semibold">
                {formatMoney(reviewMinor, tracker.currency)}
              </span>
            )}
          </div>
          {draft.message && (
            <p className="mt-2 text-sm text-warning" role="status">
              {draft.message}
            </p>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium">
              Amount ({tracker.currency})
              <Input
                inputMode="decimal"
                className="h-11"
                value={draft.amount}
                onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Transaction date
              <Input
                type="date"
                value={draft.spent_on}
                className="h-11"
                max={localDate()}
                onChange={(e) => setDraft({ ...draft, spent_on: e.target.value })}
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Merchant
              <Input
                value={draft.merchant ?? ""}
                className="h-11"
                onChange={(e) => setDraft({ ...draft, merchant: e.target.value.trimStart() })}
              />
            </label>
            <div className="grid min-w-0 gap-1.5 text-sm font-medium">
              <span>{draft.uncertain ? "Review suggested category" : "Suggested category"}</span>
              <CategoryPicker
                trackerId={tracker.id}
                value={draft.category}
                className="min-h-11"
                onChange={(category) => setDraft({ ...draft, category })}
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button className="min-h-11" disabled={busy || !validDraft} onClick={() => save(draft)}>
              <Check className="size-4" /> Save expense
            </Button>
            <Button
              className="min-h-11"
              variant="ghost"
              disabled={busy}
              onClick={() => setDraft(null)}
            >
              Discard
            </Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Changing the category remembers it for similar expenses.
          </p>
        </div>
      )}
    </section>
  );
}
