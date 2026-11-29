import { CategoryMark } from "@/components/CategoryMark";
import { parseAmountMinor, parseStatementDate } from "@/lib/transaction-input";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Pencil, Trash2 } from "lucide-react";
import { useAllCategories, useCategoryMutations } from "@/hooks/useCategories";
import { ruleKeyFor } from "@/lib/categories";
import { CategoryPicker } from "./CategoryPicker";
import {
  confirmCategory,
  deleteExpense,
  updateExpense,
  type Expense,
  type Tracker,
} from "@/lib/db";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { useExpenses } from "@/hooks/useTracker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function ExpenseLog({ tracker }: { tracker: Tracker }) {
  const queryClient = useQueryClient();
  const { data: expenses = [], isLoading } = useExpenses(tracker.id);
  const { categories } = useAllCategories(tracker.id);
  const { rememberRule } = useCategoryMutations(tracker.id);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [editing, setEditing] = useState<Expense | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["expenses", tracker.id] });

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return expenses.filter((expense) => {
      if (category !== "all" && expense.category !== category) return false;
      if (from && expense.spent_on < from) return false;
      if (to && expense.spent_on > to) return false;
      if (query) {
        const haystack = `${expense.merchant ?? ""} ${expense.note ?? ""}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [expenses, search, category, from, to]);

  function exportCsv() {
    const header = ["Date", "Amount", "Currency", "Category", "Merchant", "Note"];
    const rows = filtered.map((e) => [
      e.spent_on,
      (e.amount_minor / 100).toFixed(2),
      e.currency,
      e.category,
      e.merchant ?? "",
      e.note ?? "",
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `expenses-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="panel rise-in p-5 sm:p-7" style={{ animationDelay: "165ms" }}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">Recent transactions</h2>
        <Button variant="outline" size="sm" className="ml-auto min-h-10" onClick={exportCsv}>
          <Download className="size-4" /> Export CSV
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          aria-label="Search transactions"
          placeholder="Search merchant or note"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger aria-label="Filter categories">
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          aria-label="From date"
        />
        <Input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          aria-label="To date"
        />
      </div>

      <div className="mt-5 divide-y divide-border">
        {isLoading && <p className="py-6 text-sm text-muted-foreground">Loading…</p>}
        {!isLoading && filtered.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nothing here yet. Log your first expense above.
          </p>
        )}
        {filtered.map((expense) => (
          <article
            key={expense.id}
            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
          >
            <CategoryMark category={expense.category} />
            <div className="min-w-0">
              <p className="truncate font-medium">
                {expense.merchant ?? expense.note ?? expense.raw_text ?? "Expense"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {expense.spent_on} · {expense.category}
                {expense.was_edited && " · edited"}
                {expense.note && expense.merchant ? ` · ${expense.note}` : ""}
              </p>
              {expense.needs_review && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-warning/10 p-2">
                  <span className="text-xs text-warning">Confirm category:</span>
                  {(expense.suggested_categories.length
                    ? expense.suggested_categories
                    : [expense.category]
                  ).map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      className="rounded-full border border-warning/40 px-2.5 py-1 text-xs font-medium text-warning transition-colors hover:bg-warning hover:text-warning-foreground"
                      onClick={async () => {
                        await confirmCategory(expense.id, suggestion);
                        const keyword = ruleKeyFor({
                          merchant: expense.merchant,
                          text: expense.raw_text ?? expense.note ?? "",
                        });
                        if (keyword) await rememberRule(keyword, suggestion);
                        await refresh();
                      }}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="numeric text-right text-base font-semibold sm:text-lg">
              {formatMoney(expense.amount_minor, expense.currency as CurrencyCode)}
            </span>
            <div className="col-span-2 col-start-2 flex justify-end gap-0.5 sm:col-span-1 sm:col-start-auto">
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label="Edit"
                onClick={() => setEditing(expense)}
              >
                <Pencil className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-11 hover:text-destructive"
                aria-label="Delete"
                onClick={async () => {
                  await deleteExpense(expense);
                  await refresh();
                  toast.success("Expense deleted");
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </article>
        ))}
      </div>

      <EditDialog
        tracker={tracker}
        key={editing?.id ?? "closed"}
        expense={editing}
        onClose={() => setEditing(null)}
        onSaved={async () => {
          setEditing(null);
          await refresh();
        }}
      />
    </section>
  );
}

function EditDialog({
  tracker,
  expense,
  onClose,
  onSaved,
}: {
  tracker: Tracker;
  expense: Expense | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Other");
  const [merchant, setMerchant] = useState("");
  const [note, setNote] = useState("");
  const [spentOn, setSpentOn] = useState("");
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const { rememberRule } = useCategoryMutations(tracker.id);

  if (expense && loadedId !== expense.id) {
    setLoadedId(expense.id);
    setAmount((expense.amount_minor / 100).toFixed(2));
    setCategory(expense.category);
    setMerchant(expense.merchant ?? "");
    setNote(expense.note ?? "");
    setSpentOn(expense.spent_on);
  }

  const amountMinor = parseAmountMinor(amount, tracker.currency);
  const valid = amountMinor !== null && amountMinor > 0 && Boolean(parseStatementDate(spentOn));

  async function save() {
    if (!expense || !valid || amountMinor === null) return;
    try {
      await updateExpense(expense, {
        amount_minor: amountMinor,
        category,
        merchant: merchant.trim() || null,
        note: note.trim() || null,
        spent_on: spentOn,
      });
      if (category !== expense.category) {
        const keyword = ruleKeyFor({
          merchant: merchant.trim() || expense.merchant,
          text: expense.raw_text ?? note ?? "",
        });
        if (keyword) await rememberRule(keyword, category);
      }
      toast.success("Expense updated");
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update");
    }
  }

  return (
    <Dialog open={Boolean(expense)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit expense</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="edit-amount">Amount</Label>
            <Input
              id="edit-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-date">Date</Label>
            <Input
              id="edit-date"
              type="date"
              value={spentOn}
              onChange={(e) => setSpentOn(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>Category</Label>
            <CategoryPicker trackerId={tracker.id} value={category} onChange={setCategory} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-merchant">Merchant</Label>
            <Input
              id="edit-merchant"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-note">Note</Label>
            <Input id="edit-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!valid}>
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
