import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowRight, FileSpreadsheet, Upload } from "lucide-react";
import { categorizeExpenseBatch } from "@/lib/ai.functions";
import { localParse, resolveCategory } from "@/lib/categories";
import { insertExpenses, type Tracker } from "@/lib/db";
import { formatMoney, fromMinor } from "@/lib/money";
import { sampleStatementCsv } from "@/lib/sample-data";
import { calendarDate, localDate, parseAmountMinor, parseStatementDate } from "@/lib/transaction-input";
import {
  resolveStatementDirection,
  statementAmount,
  suggestColumns,
  type Convention,
  type Direction,
  type StatementField,
} from "@/lib/statement";
import { useAuth } from "@/hooks/useAuth";
import { useCategoryRules } from "@/hooks/useCategories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CategoryPicker } from "./CategoryPicker";

type Statement = {
  name: string;
  headers: string[];
  rows: Record<string, unknown>[];
  excelDate: (value: number) => string | null;
};

type Draft = {
  spent_on: string;
  originalDate: string;
  originalAmount: string;
  amount: string;
  direction: Direction | null;
  category: string;
  merchant: string;
  note: string;
  description: string;
  needsReview: boolean;
};

const fields: Record<StatementField, string> = {
  date: "Date",
  amount: "Signed amount",
  debit: "Debit amount",
  credit: "Credit amount",
  direction: "Direction",
  description: "Description",
};

export function ImportPanel({ tracker }: { tracker: Tracker }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const categorizeBatch = useServerFn(categorizeExpenseBatch);
  const { data: rules = [] } = useCategoryRules(tracker.id);
  const upload = useRef<HTMLInputElement>(null);
  const [statement, setStatement] = useState<Statement | null>(null);
  const [columns, setColumns] = useState(() => suggestColumns([]));
  const [convention, setConvention] = useState<Convention>("review");
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  async function handleFile(file: File) {
    if (busy) return;
    setBusy(true);
    try {
      if (!/\.(csv|xlsx|xls)$/i.test(file.name))
        throw new Error("Choose a CSV or Excel spreadsheet.");
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", raw: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
      if (!sheet) throw new Error("That file has no worksheet.");
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      const first = rows[0];
      if (!first) throw new Error("That file has no data rows.");
      const headers = Object.keys(first);
      const isExcel = !/\.csv$/i.test(file.name);
      setStatement({
        name: file.name,
        headers,
        rows,
        excelDate: (value) => {
          if (!isExcel) return null;
          const date = XLSX.SSF.parse_date_code(value, {
            date1904: workbook.Workbook?.WBProps?.date1904 ?? false,
          });
          return date ? calendarDate(date.y, date.m, date.d) : null;
        },
      });
      setColumns(suggestColumns(headers));
      setConvention("review");
      setDrafts(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read that file");
    } finally {
      setBusy(false);
    }
  }

  async function prepare() {
    if (!statement) return;
    setBusy(true);
    try {
      const rows = statement.rows.map((row) => {
        const get = (field: StatementField) => (columns[field] ? row[columns[field]] : undefined);
        const originalDate = get("date");
        const spent_on =
          typeof originalDate === "number"
            ? statement.excelDate(originalDate)
            : parseStatementDate(String(originalDate ?? ""));
        const description = String(get("description") ?? "");
        const input = {
          amount: get("amount"),
          debit: get("debit"),
          credit: get("credit"),
          direction: get("direction"),
          description,
        };
        const parsed = statementAmount(input, tracker.currency);
        const direction = resolveStatementDirection(parsed, convention);
        const signed = parsed.signedMinor;
        return {
          spent_on: spent_on ?? "",
          originalDate: String(originalDate ?? ""),
          originalAmount: [input.amount, input.debit, input.credit]
            .filter((value) => String(value ?? "").trim())
            .join(" / "),
          amount: signed === null ? "" : fromMinor(signed).toFixed(2),
          direction,
          description,
        };
      });

      const candidates = rows.filter(
        (row) => row.direction !== "incoming" && row.direction !== "refund",
      );
      let results: Awaited<ReturnType<typeof categorizeBatch>> = [];
      if (candidates.length) {
        try {
          results = await categorizeBatch({
            data: {
              currency: tracker.currency,
              items: candidates.map((row) => ({ text: `${row.amount} ${row.description}`.trim() })),
            },
          });
        } catch {
          toast.info("AI categorization is unavailable. Review the suggested categories.");
        }
      }

      let index = 0;
      setDrafts(
        rows.map((row) => {
          const ai =
            row.direction === "incoming" || row.direction === "refund"
              ? undefined
              : results[index++];
          const merchant =
            ai?.merchant ?? localParse(row.description, tracker.currency).merchant ?? "";
          const resolved = resolveCategory({
            text: row.description,
            merchant,
            ...(ai ? { aiCategory: ai.category, aiConfident: !ai.needs_review } : {}),
            rules,
          });
          return {
            ...row,
            category: resolved.category,
            merchant,
            note: ai?.note ?? row.description,
            needsReview: resolved.needsConfirmation,
          };
        }),
      );
    } finally {
      setBusy(false);
    }
  }

  function patch(index: number, changes: Partial<Draft>) {
    setDrafts(
      (current) => current?.map((row, i) => (i === index ? { ...row, ...changes } : row)) ?? null,
    );
  }

  function review(row: Draft) {
    if (row.direction === "incoming" || row.direction === "refund") return "excluded";
    if (!parseStatementDate(row.spent_on) || !parseAmountMinor(row.amount, tracker.currency))
      return "invalid";
    if (!row.direction) return "ambiguous";
    return "ready";
  }

  const ready = drafts?.filter((row) => review(row) === "ready") ?? [];
  const excluded = drafts?.filter((row) => review(row) === "excluded").length ?? 0;
  const expenseCount = `${ready.length} ${ready.length === 1 ? "expense" : "expenses"}`;
  const unresolved = (drafts?.length ?? 0) - ready.length - excluded;
  const total = ready.reduce(
    (sum, row) => sum + Math.abs(parseAmountMinor(row.amount, tracker.currency)!),
    0,
  );

  async function commit() {
    if (!user || !ready.length || unresolved || busy) return;
    setBusy(true);
    try {
      await insertExpenses(
        ready.map((row) => ({
          tracker_id: tracker.id,
          user_id: user.id,
          spent_on: row.spent_on,
          amount_minor: Math.abs(parseAmountMinor(row.amount, tracker.currency)!),
          currency: tracker.currency,
          category: row.category,
          merchant: row.merchant.trim() || null,
          note: row.note.trim() || null,
          raw_text: row.description,
          needs_review: false,
          suggested_categories: [],
          source: "import",
        })),
      );
      setDrafts(null);
      setStatement(null);
      await queryClient.invalidateQueries({ queryKey: ["expenses", tracker.id] });
      toast.success(`Saved ${expenseCount}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save import");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="page-heading rise-in">
        <h1>Import statements</h1>
        <p>Bring in a CSV or Excel statement, then review which transactions count as expenses.</p>
      </div>
      <div className="panel rise-in p-5 sm:p-7">
        <button
          type="button"
          disabled={busy}
          onClick={() => upload.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files[0];
            if (file) void handleFile(file);
          }}
          className={`flex min-h-38 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors hover:border-primary hover:bg-secondary disabled:opacity-65 ${dragging ? "border-primary bg-secondary" : "border-[#9baec5] bg-background"}`}
        >
          <span className="section-icon">
            <Upload size={18} />
          </span>
          <span className="font-semibold">
            {busy ? "Processing statement…" : "Drop a file or browse"}
          </span>
          <span className="text-sm text-muted-foreground">CSV, XLSX or XLS · First worksheet</span>
        </button>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
          <span>No statement handy?</span>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() =>
              void handleFile(
                new File([sampleStatementCsv(tracker.currency, localDate())], "sample-statement.csv", {
                  type: "text/csv",
                }),
              )
            }
          >
            Try a sample statement
          </Button>
        </div>
        <input
          ref={upload}
          type="file"
          accept=".csv,.xlsx,.xls"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFile(file);
            event.target.value = "";
          }}
        />
        {statement && (
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t pt-5">
            <span className="section-icon">
              <FileSpreadsheet size={18} />
            </span>
            <div className="min-w-0">
              <p className="break-all font-semibold">{statement.name}</p>
              <p className="text-sm text-muted-foreground">
                {statement.rows.length} statement rows
              </p>
            </div>
          </div>
        )}
      </div>

      {statement && !drafts && (
        <div className="panel rise-in p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Match statement columns</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Map a signed amount or separate debit and credit columns. Explicit directions take
            precedence.
          </p>
          <fieldset
            disabled={busy}
            className="mt-5 grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3"
          >
            {(Object.entries(fields) as [StatementField, string][]).map(([field, label]) => (
              <label key={field} className="grid min-w-0 gap-1.5 text-sm font-medium">
                {label}
                <select
                  className="field-select"
                  value={columns[field]}
                  onChange={(e) => setColumns({ ...columns, [field]: e.target.value })}
                >
                  <option value="">Unmapped</option>
                  {statement.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Sign convention for rows without a direction
              <select
                className="field-select"
                value={convention}
                onChange={(e) => setConvention(e.target.value as Convention)}
              >
                <option value="review">Confirm direction row by row</option>
                <option value="negative">Negative amounts are expenses</option>
                <option value="positive">Positive amounts are expenses</option>
              </select>
            </label>
          </fieldset>
          <Button
            className="mt-5 min-h-11"
            onClick={() => void prepare()}
            disabled={busy || !columns.date || !(columns.amount || columns.debit || columns.credit)}
          >
            {busy ? "Preparing rows…" : "Review transactions"} <ArrowRight size={16} />
          </Button>
        </div>
      )}

      {drafts && (
        <div className="panel rise-in p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">Review transactions</h2>
              <p className="mt-1 text-sm text-muted-foreground" role="status">
                {expenseCount} · {unresolved} to resolve · {excluded} excluded
              </p>
            </div>
            <p className="numeric rounded-lg bg-secondary px-3 py-2 text-sm font-semibold">
              Expense total {formatMoney(total, tracker.currency)}
            </p>
          </div>
          <fieldset disabled={busy} className="mt-5 min-w-0 space-y-3">
            <legend className="sr-only">Review rows</legend>
            {drafts.map((row, index) => {
              const status = review(row);
              const validDate = parseStatementDate(row.spent_on);
              const validAmount = parseAmountMinor(row.amount, tracker.currency);
              return (
                <div
                  key={index}
                  role="group"
                  aria-label={`Statement row ${index + 1}`}
                  className="rounded-xl border bg-background p-3.5 sm:p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">
                        {row.description || `Statement row ${index + 1}`}
                      </p>
                      <p className="break-words text-xs text-muted-foreground">
                        Original amount {row.originalAmount || "missing"}
                        {row.originalDate && !validDate ? ` · Date ${row.originalDate}` : ""}
                      </p>
                    </div>
                    <span
                      className={`rounded-md px-2 py-1 text-xs font-semibold ${status === "invalid" ? "bg-destructive/10 text-destructive" : status === "ambiguous" ? "bg-warning/10 text-warning" : "bg-secondary text-primary"}`}
                    >
                      {status === "excluded"
                        ? row.direction === "refund"
                          ? "Refund · excluded"
                          : "Incoming · excluded"
                        : status === "invalid"
                          ? "Correction required"
                          : status === "ambiguous"
                            ? "Confirm direction"
                            : row.needsReview
                              ? "Review category"
                              : "Ready"}
                    </span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                    <label className="grid min-w-0 gap-1 text-xs font-medium">
                      Date
                      <Input
                        className="h-11 sm:h-9"
                        aria-invalid={status !== "excluded" && !validDate}
                        type="date"
                        value={row.spent_on}
                        onChange={(e) => patch(index, { spent_on: e.target.value })}
                      />
                    </label>
                    <label className="grid min-w-0 gap-1 text-xs font-medium">
                      Amount ({tracker.currency})
                      <Input
                        className="h-11 sm:h-9"
                        aria-invalid={status !== "excluded" && !validAmount}
                        inputMode="decimal"
                        value={row.amount}
                        onChange={(e) => patch(index, { amount: e.target.value })}
                      />
                    </label>
                    <label className="grid min-w-0 gap-1 text-xs font-medium">
                      Direction
                      <select
                        className="field-select min-h-11 sm:min-h-9"
                        value={row.direction ?? ""}
                        onChange={(e) =>
                          patch(index, { direction: (e.target.value || null) as Direction | null })
                        }
                      >
                        <option value="">Confirm direction</option>
                        <option value="expense">Expense</option>
                        <option value="incoming">Incoming</option>
                        <option value="refund">Refund</option>
                      </select>
                    </label>
                    {status !== "excluded" && (
                      <>
                        <div className="grid min-w-0 gap-1 text-xs font-medium">
                          <span>Category</span>
                          <CategoryPicker
                            trackerId={tracker.id}
                            value={row.category}
                            className="min-h-11 sm:min-h-9"
                            onChange={(category) => patch(index, { category, needsReview: false })}
                          />
                        </div>
                        <label className="grid min-w-0 gap-1 text-xs font-medium">
                          Merchant
                          <Input
                            className="h-11 sm:h-9"
                            value={row.merchant}
                            onChange={(e) => patch(index, { merchant: e.target.value })}
                          />
                        </label>
                      </>
                    )}
                  </div>
                  {status === "invalid" && (
                    <p className="mt-2 text-xs text-destructive">
                      {!validDate
                        ? "Enter a valid date. Ambiguous dates require confirmation. "
                        : ""}
                      {!validAmount ? "Enter a nonzero amount in the tracker currency." : ""}
                    </p>
                  )}
                </div>
              );
            })}
          </fieldset>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setDrafts(null)} disabled={busy}>
              Back to mapping
            </Button>
            <Button
              onClick={() => void commit()}
              disabled={busy || unresolved > 0 || ready.length === 0}
            >
              Save {expenseCount}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
