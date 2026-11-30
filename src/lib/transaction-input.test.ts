import { describe, expect, it } from "vitest";
import { localParse, resolveCategory } from "./categories";
import { monthKey, type CurrencyCode } from "./money";
import { resolveStatementDirection, statementAmount, suggestColumns } from "./statement";
import { calendarDate, parseAmountMinor, parseStatementDate } from "./transaction-input";

describe("expense amount parsing", () => {
  it.each([
    ["€1,250.00", "EUR", 125000],
    ["₹12,500", "INR", 1250000],
    ["€45.50", "EUR", 4550],
    ["€45,50", "EUR", 4550],
    ["€1.250,50", "EUR", 125050],
    ["₹1,25,000", "INR", 12500000],
    ["$2,500.15", "USD", 250015],
    ["$.50", "USD", 50],
    ["EUR 1 250,50", "EUR", 125050],
  ] as const)("reads %s exactly with %s", (text, currency, minor) => {
    expect(parseAmountMinor(text, currency)).toBe(minor);
    expect(
      localParse(`Spent ${text} on groceries at Carrefour yesterday.`, currency),
    ).toMatchObject({
      amountMinor: minor,
      merchant: "Carrefour",
      currencyMismatch: false,
    });
  });

  it("requires confirmation for ambiguous or malformed precision, extra amounts, and other currencies", () => {
    for (const value of ["€1.250", "€1,250", "€1.2.50", "€45.505", "€4,50,25"]) {
      expect(parseAmountMinor(value, "EUR")).toBeNull();
    }
    expect(localParse("€12 lunch and €8 coffee", "EUR").amountMinor).toBeNull();
    expect(localParse("Paid $45 at the cafe", "EUR")).toMatchObject({
      amountMinor: null,
      currencyMismatch: true,
    });
    expect(localParse("Spent €10 on groceries 2025-11-30", "EUR").amountMinor).toBe(1000);
    expect(localParse("Refund -$4.50", "USD").amountMinor).toBe(-450);
  });

  it("keeps exact sign and cents and rejects excess numeric precision", () => {
    expect(parseAmountMinor("(€1.250,50)", "EUR")).toBe(-125050);
    expect(parseAmountMinor("-.35", "USD")).toBe(-35);
    expect(parseAmountMinor(45.51, "USD")).toBe(4551);
    expect(parseAmountMinor(45.511, "USD")).toBeNull();
    expect(parseAmountMinor("90071992547409.92", "USD")).toBeNull();
  });
});

describe("bank statement review", () => {
  const currency: CurrencyCode = "EUR";

  it("keeps the signed source and requires a convention for unsigned direction", () => {
    const debit = statementAmount({ amount: "-45,50" }, currency);
    const credit = statementAmount({ amount: "+550,70" }, currency);
    expect(debit.signedMinor).toBe(-4550);
    expect(credit.signedMinor).toBe(55070);
    expect(resolveStatementDirection(debit, "review")).toBeNull();
    expect(resolveStatementDirection(credit, "review")).toBeNull();
    expect(resolveStatementDirection(debit, "negative")).toBe("expense");
    expect(resolveStatementDirection(credit, "negative")).toBe("incoming");
    expect(resolveStatementDirection(debit, "positive")).toBe("incoming");
    expect(resolveStatementDirection(credit, "positive")).toBe("expense");
  });

  it("uses explicit indicators and identifies refunds separately even when the convention differs", () => {
    expect(
      resolveStatementDirection(
        statementAmount({ debit: "45.50", credit: "0" }, currency),
        "negative",
      ),
    ).toBe("expense");
    expect(
      resolveStatementDirection(statementAmount({ credit: "45.50" }, currency), "positive"),
    ).toBe("incoming");
    expect(
      resolveStatementDirection(
        statementAmount({ direction: "CR", amount: "-8.00" }, currency),
        "negative",
      ),
    ).toBe("incoming");
    expect(
      resolveStatementDirection(
        statementAmount({ description: "Salary payment", amount: "500.00" }, currency),
        "positive",
      ),
    ).toBe("incoming");
    expect(
      resolveStatementDirection(
        statementAmount({ description: "Store refund", amount: "-8.00" }, currency),
        "negative",
      ),
    ).toBe("refund");
    expect(
      resolveStatementDirection(
        statementAmount({ credit: "5.00", debit: "8.00" }, currency),
        "negative",
      ),
    ).toBeNull();
    expect(statementAmount({ amount: "€1.250", direction: "DR" }, currency).signedMinor).toBeNull();
  });

  it("maps debit and credit separately", () => {
    expect(
      suggestColumns(["Posting Date", "Money Out", "Money In", "Memo", "DR/CR"]),
    ).toMatchObject({
      date: "Posting Date",
      debit: "Money Out",
      credit: "Money In",
      direction: "DR/CR",
      amount: "",
    });
  });

  it("preserves historical dates and flags invalid or regionally ambiguous dates", () => {
    expect(parseStatementDate("2024-02-29")).toBe("2024-02-29");
    expect(parseStatementDate("31/01/2025")).toBe("2025-01-31");
    expect(parseStatementDate("01/31/2025")).toBe("2025-01-31");
    expect(parseStatementDate("31.12.25")).toBe("2025-12-31");
    for (const date of ["", "unknown", "2025-02-29", "31/04/2025", "03/04/2025", "31/01-2025"]) {
      expect(parseStatementDate(date)).toBeNull();
    }
    expect(calendarDate(1900, 2, 29)).toBeNull();
    expect(monthKey(parseStatementDate("31/01/2025")!)).toBe("2025-01");
  });
});

it("keeps remembered merchant rules ahead of keyword and AI results", () => {
  expect(
    resolveCategory({
      text: "€4 coffee",
      merchant: "Example Cafe",
      aiCategory: "Food & Dining",
      aiConfident: true,
      rules: [
        { id: "rule", tracker_id: "demo", keyword: "example cafe", category: "Personal Care" },
      ],
    }),
  ).toMatchObject({ category: "Personal Care", source: "rule" });
});
