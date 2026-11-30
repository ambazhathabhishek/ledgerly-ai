import { describe, expect, it } from "vitest";
import {
  calculateMonthOverMonth,
  calculateMonthSummary,
  percentagesAreConsistent,
} from "./insights";
import { percentOf, toMinor } from "./money";

const base = { monthKey: "2026-08", currency: "INR" as const };

describe("toMinor", () => {
  it("avoids float drift", () => {
    expect(toMinor(0.1 + 0.2)).toBe(30);
    expect(toMinor("₹1,234.56")).toBe(123456);
    expect(toMinor(19.99)).toBe(1999);
  });
});

describe("calculateMonthSummary", () => {
  it("handles zero expenses", () => {
    const s = calculateMonthSummary({ ...base, expenses: [] });
    expect(s.total_spent_minor).toBe(0);
    expect(s.transaction_count).toBe(0);
    expect(s.category_breakdown).toEqual([]);
    expect(s.savings).toBeUndefined();
    expect(percentagesAreConsistent(s)).toBe(true);
  });

  it("handles a single expense", () => {
    const s = calculateMonthSummary({
      ...base,
      expenses: [{ amount_minor: 25000, category: "Food & Dining", merchant: "Zomato" }],
    });
    expect(s.total_spent_minor).toBe(25000);
    expect(s.category_breakdown[0]!.percent_of_total).toBe(100);
    expect(s.category_breakdown[0]!.merchants[0]).toEqual({
      merchant: "Zomato",
      total_minor: 25000,
      transaction_count: 1,
    });
  });

  it("aggregates categories and merchants with percentages summing to ~100", () => {
    const s = calculateMonthSummary({
      ...base,
      expenses: [
        { amount_minor: 10000, category: "Food & Dining", merchant: "Zomato" },
        { amount_minor: 20000, category: "Food & Dining", merchant: "Zomato" },
        { amount_minor: 5000, category: "Transport", merchant: "Uber" },
        { amount_minor: 3333, category: "Shopping", merchant: null },
      ],
    });
    expect(s.total_spent_minor).toBe(38333);
    expect(s.category_breakdown[0]!.category).toBe("Food & Dining");
    expect(s.category_breakdown[0]!.merchants[0]!.total_minor).toBe(30000);
    expect(s.category_breakdown[0]!.merchants[0]!.transaction_count).toBe(2);
    expect(s.category_breakdown[2]!.merchants[0]!.merchant).toBe("Unspecified");
    expect(percentagesAreConsistent(s)).toBe(true);
  });

  it("omits savings without a budget and computes negative savings with one", () => {
    const noBudget = calculateMonthSummary({ ...base, expenses: [], budgetMinor: null });
    expect(noBudget.savings).toBeUndefined();

    const over = calculateMonthSummary({
      ...base,
      budgetMinor: 100000,
      expenses: [{ amount_minor: 150000, category: "Rent & Housing", merchant: "Landlord" }],
    });
    expect(over.savings).toEqual({
      budget_minor: 100000,
      spent_minor: 150000,
      savings_minor: -50000,
      savings_percent: -50,
    });
  });

  it("keeps a zero-spend category out of the breakdown", () => {
    const s = calculateMonthSummary({
      ...base,
      expenses: [{ amount_minor: 0, category: "Gifts & Donations", merchant: "Freebie" }],
    });
    expect(s.total_spent_minor).toBe(0);
    expect(s.category_breakdown[0]!.percent_of_total).toBe(0);
  });
});

describe("calculateMonthOverMonth", () => {
  it("is unavailable without previous data", () => {
    expect(calculateMonthOverMonth(5000, null)).toEqual({ available: false });
  });

  it("computes percent change", () => {
    expect(calculateMonthOverMonth(15000, 10000)).toEqual({
      available: true,
      percent_change_total: 50,
      previous_total_minor: 10000,
    });
    expect(calculateMonthOverMonth(7500, 10000).percent_change_total).toBe(-25);
  });

  it("handles a zero previous month", () => {
    expect(calculateMonthOverMonth(0, 0)).toEqual({
      available: true,
      previous_total_minor: 0,
      percent_change_total: 0,
    });
    expect(calculateMonthOverMonth(50000, 0)).toEqual({
      available: true,
      previous_total_minor: 0,
    });
  });

  it.each([
    [75000, 50],
    [25000, -50],
    [0, -100],
  ] as const)("compares %s minor units with 50000", (amount, expected) => {
    expect(calculateMonthOverMonth(amount, 50000).percent_change_total).toBe(expected);
  });

  it("reconciles integer category and merchant totals and rounds the display average", () => {
    const summary = calculateMonthSummary({
      ...base,
      expenses: [
        { amount_minor: 1054, category: "Groceries", merchant: "Example Market" },
        { amount_minor: 1055, category: "Groceries", merchant: "Example Market" },
        { amount_minor: 195, category: "Transport", merchant: "Example Rail" },
      ],
    });
    expect(summary.total_spent_minor).toBe(2304);
    expect(summary.average_transaction_minor).toBe(768);
    expect(summary.category_breakdown.reduce((n, item) => n + item.total_minor, 0)).toBe(2304);
    for (const category of summary.category_breakdown) {
      expect(category.merchants.reduce((n, item) => n + item.total_minor, 0)).toBe(
        category.total_minor,
      );
    }
    expect(calculateMonthSummary({ ...base, expenses: [] }).average_transaction_minor).toBe(0);
  });
});

describe("percentOf", () => {
  it("guards divide by zero", () => {
    expect(percentOf(100, 0)).toBe(0);
  });
});
