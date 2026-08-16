import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { CATEGORIES } from "@/lib/ai-prompts";
import { categorizeExpenseBatch } from "@/lib/ai.functions";
import { insertExpenses, type Tracker } from "@/lib/db";
import { formatMoney, toMinor } from "@/lib/money";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Draft = {
  spent_on: string;
  amount: string;
  category: string;
  merchant: string;
  note: string;
  description: string;
  needs_review: boolean;
};

const HEADER_ALIASES: Record<string, "date" | "amount" | "description"> = {
  date: "date",
  "transaction date": "date",
  "txn date": "date",
  when: "date",
  amount: "amount",
  value: "amount",
  debit: "amount",
  spent: "amount",
  description: "description",
  details: "description",
  narration: "description",
  particulars: "description",
  memo: "description",
  note: "description",
};

function normalizeDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value ?? "").trim();
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const year = dmy[3]!.length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
  }
  return new Date().toISOString().slice(0, 10);
}

export function ImportPanel({ tracker }: { tracker: Tracker }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const categorizeBatch = useServerFn(categorizeExpenseBatch);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const sheetName = workbook.SheetNames[0]!;
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName]!, {
        defval: "",
      });
      if (rows.length === 0) throw new Error("That file has no rows.");

      const mapped = rows
        .map((row) => {
          const picked: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(row)) {
            const alias = HEADER_ALIASES[key.trim().toLowerCase()];
            if (alias && picked[alias] === undefined) picked[alias] = value;
          }
          return picked;
        })
        .filter((row) => row["amount"] !== undefined || row["description"] !== undefined);

      if (mapped.length === 0) {
        throw new Error("Couldn't find Date / Amount / Description columns.");
      }

      const results = await categorizeBatch({
        data: {
          currency: tracker.currency,
          items: mapped.map((row) => ({
            text: `${row["amount"] ?? ""} ${row["description"] ?? ""}`.trim(),
          })),
        },
      });

      setDrafts(
        mapped.map((row, index) => {
          const ai = results[index]!;
          const sheetAmount = Number(String(row["amount"] ?? "").replace(/[^0-9.\-]/g, ""));
          const amount = Number.isFinite(sheetAmount) && sheetAmount !== 0 ? Math.abs(sheetAmount) : ai.amount;
          return {
            spent_on: normalizeDate(row["date"]),
            amount: amount.toFixed(2),
            category: ai.category,
            merchant: ai.merchant ?? "",
            note: ai.note ?? String(row["description"] ?? ""),
            description: String(row["description"] ?? ""),
            needs_review: ai.needs_review,
          };
        }),
      );
      toast.success(`${mapped.length} rows ready to review`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read that file");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  async function commit() {
    if (!drafts || !user) return;
    setBusy(true);
    try {
      await insertExpenses(
        drafts.map((draft) => ({
          tracker_id: tracker.id,
          user_id: user.id,
          spent_on: draft.spent_on,
          amount_minor: toMinor(draft.amount),
          currency: tracker.currency,
          category: draft.category,
          merchant: draft.merchant.trim() || null,
          note: draft.note.trim() || null,
          raw_text: draft.description,
          needs_review: false,
          suggested_categories: [],
          source: "import",
        })),
      );
      await queryClient.invalidateQueries({ queryKey: ["expenses", tracker.id] });
      setDrafts(null);
      toast.success("Import saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save import");
    } finally {
      setBusy(false);
    }
  }

  function patch(index: number, changes: Partial<Draft>) {
    setDrafts((current) =>
      current ? current.map((row, i) => (i === index ? { ...row, ...changes } : row)) : current,
    );
  }

  const total = drafts?.reduce((acc, d) => acc + toMinor(d.amount), 0) ?? 0;

  return (
    <section className="panel p-6">
      <h1 className="text-2xl font-semibold">Import a spreadsheet</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        CSV or XLSX with <strong>Date</strong>, <strong>Amount</strong> and{" "}
        <strong>Description</strong> columns. Every description is categorized by AI, then you review
        before anything is saved.
      </p>

      <label className="mt-5 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-secondary/40 px-4 py-8 text-sm text-muted-foreground transition-colors hover:border-primary/60">
        <Upload className="size-4" />
        {busy ? "Working…" : "Choose a CSV or XLSX file"}
        <input
          type="file"
          accept=".csv,.xlsx,.xls"
          className="hidden"
          onChange={handleFile}
          disabled={busy}
        />
      </label>

      {drafts && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold">Review {drafts.length} rows</h2>
            <span className="numeric text-sm text-muted-foreground">
              Total {formatMoney(total, tracker.currency)}
            </span>
            <div className="ml-auto flex gap-2">
              <Button variant="ghost" onClick={() => setDrafts(null)} disabled={busy}>
                Discard
              </Button>
              <Button onClick={commit} disabled={busy}>
                Save {drafts.length} expenses
              </Button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {drafts.map((draft, index) => (
              <div
                key={index}
                className="grid gap-2 rounded-xl border border-border bg-secondary/30 p-3 sm:grid-cols-[8rem_7rem_1fr_1fr]"
              >
                <Input
                  type="date"
                  value={draft.spent_on}
                  onChange={(e) => patch(index, { spent_on: e.target.value })}
                />
                <Input
                  value={draft.amount}
                  onChange={(e) => patch(index, { amount: e.target.value })}
                  className="numeric"
                />
                <Select value={draft.category} onValueChange={(v) => patch(index, { category: v })}>
                  <SelectTrigger className={draft.needs_review ? "border-warning" : undefined}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  value={draft.merchant}
                  placeholder="Merchant"
                  onChange={(e) => patch(index, { merchant: e.target.value })}
                />
                <p className="text-xs text-muted-foreground sm:col-span-4">{draft.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
