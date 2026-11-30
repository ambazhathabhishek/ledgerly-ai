import { percentOf, sumMinor, type CurrencyCode } from "./money";

export type CalcExpense = {
  amount_minor: number;
  category: string;
  merchant: string | null;
};

export type MerchantTotal = {
  merchant: string;
  total_minor: number;
  transaction_count: number;
};

export type CategoryTotal = {
  category: string;
  total_minor: number;
  transaction_count: number;
  percent_of_total: number;
  merchants: MerchantTotal[];
};

export type SavingsBlock = {
  budget_minor: number;
  spent_minor: number;
  savings_minor: number;
  savings_percent: number;
};

export type MonthSummary = {
  month_key: string;
  currency: CurrencyCode;
  total_spent_minor: number;
  transaction_count: number;
  average_transaction_minor: number;
  category_breakdown: CategoryTotal[];
  savings?: SavingsBlock;
};

export type MonthOverMonth = {
  available: boolean;
  percent_change_total?: number;
  previous_total_minor?: number;
};

/**
 * Pure, testable calculation of everything numeric on the insights screen.
 * The AI never computes any of these values — it only interprets them.
 */
export function calculateMonthSummary(params: {
  monthKey: string;
  currency: CurrencyCode;
  expenses: CalcExpense[];
  budgetMinor?: number | null;
}): MonthSummary {
  const { expenses } = params;
  const total = sumMinor(expenses.map((e) => e.amount_minor));

  const byCategory = new Map<string, CalcExpense[]>();
  for (const expense of expenses) {
    const key = expense.category || "Other";
    const list = byCategory.get(key);
    if (list) list.push(expense);
    else byCategory.set(key, [expense]);
  }

  const category_breakdown: CategoryTotal[] = [...byCategory.entries()]
    .map(([category, items]) => {
      const categoryTotal = sumMinor(items.map((i) => i.amount_minor));
      const merchantMap = new Map<string, MerchantTotal>();
      for (const item of items) {
        const merchant = (item.merchant ?? "").trim() || "Unspecified";
        const existing = merchantMap.get(merchant);
        if (existing) {
          existing.total_minor += Math.round(item.amount_minor);
          existing.transaction_count += 1;
        } else {
          merchantMap.set(merchant, {
            merchant,
            total_minor: Math.round(item.amount_minor),
            transaction_count: 1,
          });
        }
      }
      return {
        category,
        total_minor: categoryTotal,
        transaction_count: items.length,
        percent_of_total: percentOf(categoryTotal, total),
        merchants: [...merchantMap.values()].sort((a, b) => b.total_minor - a.total_minor),
      };
    })
    .sort((a, b) => b.total_minor - a.total_minor);

  const summary: MonthSummary = {
    month_key: params.monthKey,
    currency: params.currency,
    total_spent_minor: total,
    transaction_count: expenses.length,
    average_transaction_minor: expenses.length ? Math.round(total / expenses.length) : 0,
    category_breakdown,
  };

  // Savings is omitted entirely (not zeroed) when no budget is set.
  if (params.budgetMinor != null && params.budgetMinor > 0) {
    const savings = params.budgetMinor - total;
    summary.savings = {
      budget_minor: params.budgetMinor,
      spent_minor: total,
      savings_minor: savings,
      savings_percent: percentOf(savings, params.budgetMinor),
    };
  }

  return summary;
}

export function calculateMonthOverMonth(
  currentTotalMinor: number,
  previousTotalMinor: number | null | undefined,
): MonthOverMonth {
  if (previousTotalMinor == null) return { available: false };
  if (previousTotalMinor === 0) {
    return {
      available: true,
      previous_total_minor: 0,
      ...(currentTotalMinor === 0 ? { percent_change_total: 0 } : {}),
    };
  }
  return {
    available: true,
    percent_change_total:
      Math.round(((currentTotalMinor - previousTotalMinor) / previousTotalMinor) * 1000) / 10,
    previous_total_minor: previousTotalMinor,
  };
}

export function topSpendingCandidates(summary: MonthSummary, limit = 3): CategoryTotal[] {
  return summary.category_breakdown.slice(0, limit);
}

/** Percentages must sum to ~100 (rounding tolerance) whenever there is spend. */
export function percentagesAreConsistent(summary: MonthSummary, tolerance = 0.5): boolean {
  if (summary.total_spent_minor === 0) return summary.category_breakdown.length === 0;
  const sum = summary.category_breakdown.reduce((acc, c) => acc + c.percent_of_total, 0);
  return Math.abs(sum - 100) <= tolerance;
}
