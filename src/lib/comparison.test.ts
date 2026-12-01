import { describe, expect, it } from "vitest";
import {
  analyzeComparison,
  comparisonMonthOptions,
  normalizeComparisonSelection,
  recentComparisonMonths,
  type ComparisonExpense,
} from "./comparison";

function expense(
  month: string,
  amount: number,
  category = "Groceries",
  merchant: string | null = null,
  currency = "EUR",
): ComparisonExpense {
  return { spent_on: `${month}-12`, amount_minor: amount, category, merchant, currency };
}

describe("comparison periods", () => {
  it.each([2, 3, 6, 12] as const)(
    "compares the most recent %i calendar months in order",
    (count) => {
      const months = recentComparisonMonths("2026-03", count);
      const expenses = months.map((month, i) => expense(month, (i + 1) * 100));
      const result = analyzeComparison(expenses, months, "EUR");

      expect(months).toHaveLength(count);
      expect(months).toEqual([...months].sort());
      expect(months[0]).toBe({ 2: "2026-02", 3: "2026-01", 6: "2025-10", 12: "2025-04" }[count]);
      expect(result.months.map((month) => month.minor)).toEqual(
        expenses.map((row) => row.amount_minor),
      );
      expect(result.total).toBe((count * (count + 1) * 100) / 2);
      expect(result.average).toBe(((count + 1) * 100) / 2);
      expect(result.lowest?.minor).toBe(100);
      expect(result.highest?.minor).toBe(count * 100);
      expect(result.changes).toHaveLength(count - 1);
    },
  );

  it("allows unrelated historical months and enforces 2–12 distinct options", () => {
    const expenses = [expense("2024-06", 120), expense("2025-01", 490), expense("2026-04", 510)];
    const options = comparisonMonthOptions(expenses, "2026-04");
    const chosen = normalizeComparisonSelection(["2026-04", "2024-06", "2026-04"], options);
    expect(chosen).toEqual(["2024-06", "2026-04"]);
    const result = analyzeComparison(expenses, chosen!, "EUR");
    expect(result.total).toBe(630);
    expect(result.changes[0]).toMatchObject({ difference: 390, percent: 325 });
    expect(normalizeComparisonSelection(["2026-04", "2029-01"], options)).toBeNull();
    expect(normalizeComparisonSelection(options, options)).toBeNull();
  });
});

describe("comparison financial calculations", () => {
  it("keeps missing months and recorded zeroes distinct in totals, charts and changes", () => {
    const result = analyzeComparison(
      [
        expense("2026-01", 750),
        expense("2026-03", 0),
        expense("2026-04", 500),
        expense("2026-05", 0),
      ],
      ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"],
      "EUR",
    );
    expect(result.months.map((month) => month.minor)).toEqual([750, null, 0, 500, 0]);
    expect(result.total).toBe(1250);
    expect(result.average).toBe(313);
    expect(result.lowest).toMatchObject({ key: "2026-03", minor: 0 });
    expect(result.changes.slice(0, 2)).toEqual([null, null]);
    expect(result.changes[2]).toMatchObject({ difference: 500, percent: null });
    expect(result.changes[3]).toMatchObject({ difference: -500, percent: -100 });
    const twoZeroes = analyzeComparison(
      [expense("2026-01", 0), expense("2026-02", 0)],
      ["2026-01", "2026-02"],
      "EUR",
    );
    expect(twoZeroes.changes[0]).toMatchObject({ difference: 0, percent: null });
  });

  it("reports an empty dataset as unavailable", () => {
    const result = analyzeComparison([], ["2026-01", "2026-02"], "EUR");
    expect(result).toMatchObject({
      total: 0,
      average: null,
      lowest: null,
      highest: null,
      knownCount: 0,
      changes: [null],
      categories: [],
    });
    expect(result.intelligence.trajectory).toBeNull();
  });

  it("keeps currencies separate, excludes negative legacy rows, and reconciles every monthly total", () => {
    const rows = [
      expense("2026-01", 1500),
      expense("2026-01", 2000, "Transport"),
      expense("2026-01", 400, "Rent & Housing", null, "INR"),
      expense("2026-02", 5020, "Shopping"),
      expense("2026-02", -4000, "Shopping"),
      expense("2026-03", 130, "Groceries", null, "USD"),
    ];
    const keys = ["2026-01", "2026-02", "2026-03"];
    const result = analyzeComparison(rows, keys, "EUR");

    expect(result.excludedCurrencyCount).toBe(2);
    expect(result.months.map((month) => month.minor)).toEqual([3500, 5020, null]);
    expect(result.categories.reduce((total, category) => total + category.total, 0)).toBe(
      result.total,
    );
    for (const [index, month] of result.months.entries()) {
      if (month.minor === null) {
        expect(result.categories.every((category) => category.points[index]?.minor === null)).toBe(
          true,
        );
      } else {
        expect(
          result.categories.reduce((total, category) => total + category.points[index]!.minor!, 0),
        ).toBe(month.minor);
      }
    }
    expect(analyzeComparison(rows, keys, "INR").total).toBe(400);
    expect(analyzeComparison(rows, keys, "USD").total).toBe(130);
  });

  it("shows new and disappearing categories, without treating missing months as zero", () => {
    const result = analyzeComparison(
      [
        expense("2026-01", 100, "Groceries"),
        expense("2026-02", 300, "Shopping"),
        expense("2026-04", 600, "Transport"),
      ],
      ["2026-01", "2026-02", "2026-03", "2026-04"],
      "EUR",
    );
    expect(result.intelligence.newlyAppearing.map((category) => category.name)).toEqual([
      "Shopping",
    ]);
    expect(
      result.categories.find((category) => category.name === "Groceries")?.change,
    ).toMatchObject({ difference: -100, percent: -100 });
    expect(
      result.categories
        .find((category) => category.name === "Shopping")
        ?.points.map((point) => point.minor),
    ).toEqual([0, 300, null, 0]);
  });
});

describe("transaction-based comparison intelligence", () => {
  it("finds measured movements, stable categories, and substantiated recurring charge changes", () => {
    const rows = [
      expense("2026-01", 10000, "Rent & Housing", "Acacia"),
      expense("2026-02", 10000, "Rent & Housing", "Acacia"),
      expense("2026-03", 10000, "Rent & Housing", "Acacia"),
      expense("2026-04", 12000, "Rent & Housing", "Acacia"),
      expense("2026-05", 12000, "Rent & Housing", "Acacia"),
      expense("2026-03", 2000),
      expense("2026-04", 2040),
      expense("2026-05", 2080),
      expense("2026-04", 5000, "Shopping"),
    ];
    const selected = ["2026-03", "2026-04", "2026-05"];
    const result = analyzeComparison(rows, selected, "EUR");
    const insights = result.intelligence;
    expect(insights).toEqual(
      analyzeComparison([...rows].reverse(), [...selected].reverse(), "EUR").intelligence,
    );
    expect(insights.largestIncrease).toMatchObject({ difference: 7040, percent: 58.7 });
    expect(insights.largestDecrease).toMatchObject({ difference: -4960, percent: -26.1 });
    expect(insights.trajectory).toMatchObject({ difference: 2080, percent: 17.3 });
    expect(insights).toMatchObject({ increases: 1, decreases: 1 });
    expect(insights.consistent.map((category) => category.name)).toEqual(["Groceries"]);
    expect(insights.consistent[0]?.consistent?.spread).toBe(4);
    expect(insights.recurring).toMatchObject([
      { merchant: "Acacia", change: { difference: 2000, percent: 20 } },
    ]);
    expect(result.highest?.key).toBe("2026-04");
    expect(analyzeComparison(rows, ["2026-03", "2026-05"], "EUR").intelligence.recurring).toEqual(
      [],
    );
  });
});

it("reports an unmatched recurring charge only when the later month has records", () => {
  const priorCharges = ["2026-01", "2026-02", "2026-03"].map((month) =>
    expense(month, 8000, "Bills & Utilities", "Example Energy"),
  );
  const months = ["2026-03", "2026-04"];
  expect(analyzeComparison(priorCharges, months, "EUR").intelligence.recurring).toEqual([]);
  const comparison = analyzeComparison([...priorCharges, expense("2026-04", 600)], months, "EUR");
  expect(comparison.intelligence.recurring).toMatchObject([
    {
      merchant: "Example Energy",
      nextRecorded: false,
      change: { difference: -8000, percent: -100 },
    },
  ]);
});
