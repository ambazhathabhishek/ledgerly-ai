import type { CurrencyCode } from "./money";
import { parseAmountMinor } from "./transaction-input";

const aliases = {
  date: ["date", "transaction date", "txn date", "when", "posting date", "value date"],
  amount: ["amount", "value", "transaction amount"],
  debit: ["debit", "debit amount", "withdrawal", "withdrawals", "money out", "spent"],
  credit: ["credit", "credit amount", "deposit", "deposits", "money in"],
  description: ["description", "details", "narration", "particulars", "memo", "note"],
  direction: ["direction", "type", "transaction type", "debit/credit", "dr/cr", "credit/debit"],
};

export type StatementField = keyof typeof aliases;
export type Direction = "expense" | "incoming" | "refund";
export type Convention = "review" | "negative" | "positive";

export function suggestColumns(headers: string[]) {
  return Object.fromEntries(
    Object.entries(aliases).map(([field, names]) => [
      field,
      headers.find((header) => names.includes(header.trim().toLowerCase())) ?? "",
    ]),
  ) as Record<StatementField, string>;
}

export function statementAmount(
  row: Partial<Record<StatementField, unknown>>,
  currency: CurrencyCode,
): { signedMinor: number | null; direction: Direction | null; inferFromSign: boolean } {
  const amount = parseAmountMinor(row.amount, currency);
  const debit = parseAmountMinor(row.debit, currency);
  const credit = parseAmountMinor(row.credit, currency);
  const populated = (value: unknown) => String(value ?? "").trim() !== "";
  const unknownSplit =
    (populated(row.debit) && debit === null) || (populated(row.credit) && credit === null);
  const conflictingSplit = Boolean(debit && credit);
  const explicit = String(row.direction ?? "")
    .trim()
    .toLowerCase();
  const description = String(row.description ?? "");
  const refund = /\b(refunds?|reversal|chargeback|reimbursement)\b/i.test(
    `${explicit} ${description}`,
  );
  const typed = /^(debit|d|dr|withdrawal|outgoing|expense|payment sent)$/.test(explicit)
    ? "expense"
    : /^(credit|c|cr|deposit|incoming|income|salary|payment received)$/.test(explicit)
      ? "incoming"
      : null;
  const split = debit ? "expense" : credit ? "incoming" : null;
  const conflict = conflictingSplit || unknownSplit || Boolean(split && typed && split !== typed);
  const incomingDescription =
    /^(salary|payroll|direct deposit|payment received|incoming transfer)\b/i.test(
      description.trim(),
    );
  const direction = refund
    ? "refund"
    : conflict
      ? null
      : (typed ?? split ?? (incomingDescription ? "incoming" : null));
  return {
    signedMinor: conflictingSplit || unknownSplit ? null : debit || credit || amount,
    direction,
    inferFromSign: !direction && !conflict && !explicit,
  };
}

export function resolveStatementDirection(
  entry: ReturnType<typeof statementAmount>,
  convention: Convention,
): Direction | null {
  const { direction, signedMinor, inferFromSign } = entry;
  if (direction || !inferFromSign || !signedMinor || convention === "review") return direction;
  return signedMinor < 0 === (convention === "negative") ? "expense" : "incoming";
}
