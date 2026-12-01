import { calculateMonthOverMonth, calculateMonthSummary, type MonthSummary } from "./insights";
import { previousMonthKey, sumMinor, type CurrencyCode } from "./money";

export const comparisonPresets = [2, 3, 6, 12] as const;
export type ComparisonPreset = (typeof comparisonPresets)[number];
export type ComparisonExpense = {
  spent_on: string;
  amount_minor: number;
  currency: string;
  category: string;
  merchant: string | null;
};

export function recentComparisonMonths(current: string, count: ComparisonPreset) {
  const keys = [current];
  while (keys.length < count) {
    current = previousMonthKey(current);
    keys.unshift(current);
  }
  return keys;
}

export function comparisonMonthOptions(expenses: readonly ComparisonExpense[], current: string) {
  const months = new Set(recentComparisonMonths(current, 12));
  for (const expense of expenses) months.add(expense.spent_on.slice(0, 7));
  return [...months].sort().reverse();
}

export function normalizeComparisonSelection(keys: readonly string[], options: readonly string[]) {
  const selected = [...new Set(keys)].filter((key) => options.includes(key)).sort();
  return selected.length >= 2 && selected.length <= 12 ? selected : null;
}

type Point = { key: string; minor: number | null };
type RecordedPoint = { key: string; minor: number };
type Change = {
  from: RecordedPoint;
  to: RecordedPoint;
  difference: number;
  percent: number | null;
};

function recorded<T extends Point>(point: T): point is T & RecordedPoint {
  return point.minor !== null;
}

function changeBetween(from: Point, to: Point): Change | null {
  if (!recorded(from) || !recorded(to)) return null;
  return {
    from,
    to,
    difference: to.minor - from.minor,
    percent:
      from.minor === 0
        ? null
        : (calculateMonthOverMonth(to.minor, from.minor).percent_change_total ?? null),
  };
}

function adjacentChanges(points: Point[]) {
  return points.slice(1).map((point, index) => changeBetween(points[index]!, point));
}

function extrema(points: RecordedPoint[]) {
  let highest = points[0] ?? null;
  let lowest = highest;
  for (const point of points) {
    if (highest && point.minor > highest.minor) highest = point;
    if (lowest && point.minor < lowest.minor) lowest = point;
  }
  return { highest, lowest };
}

function recurringChanges(changes: (Change | null)[], summaryFor: (key: string) => MonthSummary) {
  const result: { merchant: string; category: string; change: Change; nextRecorded: boolean }[] =
    [];
  for (const pair of changes) {
    if (!pair || previousMonthKey(pair.to.key) !== pair.from.key) continue;
    const baseline = summaryFor(pair.from.key);
    const previousKey = previousMonthKey(pair.from.key);
    const earlier = [summaryFor(previousKey), summaryFor(previousMonthKey(previousKey))];
    const latest = summaryFor(pair.to.key);

    for (const category of baseline.category_breakdown) {
      for (const merchant of category.merchants) {
        if (
          merchant.merchant === "Unspecified" ||
          merchant.transaction_count !== 1 ||
          merchant.total_minor <= 0
        )
          continue;
        const matchingCharge = (month: MonthSummary) =>
          month.category_breakdown
            .find((item) => item.category === category.category)
            ?.merchants.find((item) => item.merchant === merchant.merchant);
        if (
          !earlier.every((month) => {
            const item = matchingCharge(month);
            return item?.transaction_count === 1 && item.total_minor > 0;
          })
        )
          continue;

        const next = matchingCharge(latest);
        if (next && next.transaction_count !== 1) continue;
        const change = changeBetween(
          { key: pair.from.key, minor: merchant.total_minor },
          { key: pair.to.key, minor: next?.total_minor ?? 0 },
        );
        if (change && change.percent !== null && Math.abs(change.percent) >= 10) {
          result.push({
            merchant: merchant.merchant,
            category: category.category,
            change,
            nextRecorded: Boolean(next),
          });
        }
      }
    }
  }
  return result.sort(
    (a, b) =>
      Math.abs(b.change.difference) - Math.abs(a.change.difference) ||
      a.change.to.key.localeCompare(b.change.to.key) ||
      a.merchant.localeCompare(b.merchant) ||
      a.category.localeCompare(b.category),
  );
}

export function analyzeComparison(
  expenses: readonly ComparisonExpense[],
  selected: readonly string[],
  currency: CurrencyCode,
) {
  const keys = [...new Set(selected)].sort();
  const selectedKeys = new Set(keys);
  const byMonth = new Map<string, ComparisonExpense[]>();
  let excludedCurrencyCount = 0;
  for (const expense of expenses) {
    const key = expense.spent_on.slice(0, 7);
    if (expense.currency !== currency) {
      if (selectedKeys.has(key)) excludedCurrencyCount += 1;
      continue;
    }
    // Statement credits and refunds aren't saved as expenses. Ignore legacy negative amounts too.
    if (!Number.isSafeInteger(expense.amount_minor) || expense.amount_minor < 0) continue;
    const bucket = byMonth.get(key);
    if (bucket) bucket.push(expense);
    else byMonth.set(key, [expense]);
  }

  const summaries = new Map<string, MonthSummary>();
  function summaryFor(key: string) {
    let summary = summaries.get(key);
    if (!summary) {
      summary = calculateMonthSummary({
        monthKey: key,
        currency,
        expenses: byMonth.get(key) ?? [],
      });
      summaries.set(key, summary);
    }
    return summary;
  }

  const months = keys.map((key) => {
    const summary = summaryFor(key);
    return {
      key,
      count: summary.transaction_count,
      minor: summary.transaction_count ? summary.total_spent_minor : null,
    };
  });
  const known = months.filter(recorded);
  const changes = adjacentChanges(months);
  const measuredChanges = changes.filter((change) => change !== null);
  const largestIncrease = measuredChanges.reduce<Change | null>(
    (best, change) => (change.difference > (best?.difference ?? 0) ? change : best),
    null,
  );
  const largestDecrease = measuredChanges.reduce<Change | null>(
    (best, change) => (change.difference < (best?.difference ?? 0) ? change : best),
    null,
  );
  const first = known[0];
  const last = known.at(-1);
  const trajectory = first && last && first !== last ? changeBetween(first, last) : null;
  const total = sumMinor(known.map((month) => month.minor));
  const { highest, lowest } = extrema(known);

  const categoryMonths = months.map(
    (month) =>
      new Map(
        summaryFor(month.key).category_breakdown.map((category) => [
          category.category,
          category.total_minor,
        ]),
      ),
  );
  const names = new Set(categoryMonths.flatMap((categories) => [...categories.keys()]));
  const categories = [...names]
    .map((name) => {
      const points = months.map((month, index) => ({
        key: month.key,
        minor: month.minor === null ? null : (categoryMonths[index]?.get(name) ?? 0),
      }));
      const knownPoints = points.filter(recorded);
      const range = extrema(knownPoints);
      const first = knownPoints[0];
      const last = knownPoints.at(-1);
      const monthlyChanges = adjacentChanges(points);
      const firstSpendIndex = points.findIndex((month) => (month.minor ?? 0) > 0);
      const appearance = firstSpendIndex > 0 ? (monthlyChanges[firstSpendIndex - 1] ?? null) : null;
      const consistent =
        knownPoints.length >= 2 &&
        knownPoints.length === months.length &&
        range.lowest &&
        range.highest &&
        range.lowest.minor > 0 &&
        (range.highest.minor - range.lowest.minor) * 100 <= range.lowest.minor * 5
          ? {
              low: range.lowest,
              high: range.highest,
              spread: changeBetween(range.lowest, range.highest)!.percent,
            }
          : null;
      return {
        name,
        points,
        total: sumMinor(knownPoints.map((point) => point.minor)),
        change: first && last && first !== last ? changeBetween(first, last) : null,
        appearance,
        consistent,
      };
    })
    .filter((category) => category.total > 0)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  return {
    months,
    knownCount: known.length,
    changes,
    total,
    average: known.length ? Math.round(total / known.length) : null,
    highest,
    lowest,
    categories,
    excludedCurrencyCount,
    intelligence: {
      largestIncrease,
      largestDecrease,
      trajectory,
      increases: measuredChanges.filter((change) => change.difference > 0).length,
      decreases: measuredChanges.filter((change) => change.difference < 0).length,
      newlyAppearing: categories.filter((category) => category.appearance !== null),
      consistent: categories.filter((category) => category.consistent !== null),
      recurring: recurringChanges(changes, summaryFor),
    },
  };
}

export type Comparison = ReturnType<typeof analyzeComparison>;
export type SpendingChange = NonNullable<Comparison["changes"][number]>;
