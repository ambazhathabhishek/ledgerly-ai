import type { CurrencyCode } from "./money";

export type SampleExpense = {
  spent_on: string;
  amount: number;
  category: string;
  merchant: string;
  note: string;
};

// Amounts are written in USD-like units and scaled per currency.
const SCALE: Record<CurrencyCode, number> = { USD: 1, EUR: 0.92, INR: 83 };

type Template = { day: number; amount: number; category: string; merchant: string; note: string };

const MONTHLY: Template[] = [
  { day: 1, amount: 1200, category: "Rent & Housing", merchant: "Greenview Apartments", note: "Monthly rent" },
  { day: 3, amount: 64, category: "Bills & Utilities", merchant: "City Power", note: "Electricity bill" },
  { day: 5, amount: 45, category: "Bills & Utilities", merchant: "Airtel Fiber", note: "Internet" },
  { day: 7, amount: 15.49, category: "Entertainment", merchant: "Netflix", note: "Subscription" },
  { day: 8, amount: 10.99, category: "Entertainment", merchant: "Spotify", note: "Subscription" },
  { day: 4, amount: 86, category: "Groceries", merchant: "BigBasket", note: "Weekly groceries" },
  { day: 11, amount: 72, category: "Groceries", merchant: "DMart", note: "Weekly groceries" },
  { day: 18, amount: 91, category: "Groceries", merchant: "Whole Foods", note: "Weekly groceries" },
  { day: 25, amount: 68, category: "Groceries", merchant: "blinkit", note: "Top-up groceries" },
  { day: 6, amount: 24, category: "Food & Dining", merchant: "Zomato", note: "Dinner delivery" },
  { day: 13, amount: 38, category: "Food & Dining", merchant: "The Olive Bistro", note: "Dinner out" },
  { day: 20, amount: 9.5, category: "Food & Dining", merchant: "Starbucks", note: "Coffee" },
  { day: 27, amount: 31, category: "Food & Dining", merchant: "Swiggy", note: "Lunch delivery" },
  { day: 9, amount: 18, category: "Transport", merchant: "Uber", note: "Ride to office" },
  { day: 22, amount: 42, category: "Transport", merchant: "Shell", note: "Fuel" },
  { day: 15, amount: 35, category: "Health", merchant: "Apollo Pharmacy", note: "Medicines" },
];

// Extra spending per month offset (0 = six months ago … 6 = this month).
const EXTRAS: Template[][] = [
  [{ day: 14, amount: 120, category: "Shopping", merchant: "Zara", note: "Summer clothes" }],
  [{ day: 19, amount: 340, category: "Travel", merchant: "IndiGo", note: "Weekend flight" }],
  [{ day: 10, amount: 89, category: "Education", merchant: "Coursera", note: "Online course" }],
  [{ day: 16, amount: 55, category: "Personal Care", merchant: "Urban Company", note: "Haircut & spa" }],
  [
    { day: 12, amount: 150, category: "Gifts & Donations", merchant: "Amazon", note: "Festival gifts" },
    { day: 21, amount: 64, category: "Food & Dining", merchant: "Barbeque Nation", note: "Family dinner" },
  ],
  [
    { day: 24, amount: 260, category: "Shopping", merchant: "Amazon", note: "Black Friday deals" },
    { day: 28, amount: 48, category: "Entertainment", merchant: "PVR Cinemas", note: "Movie night" },
  ],
  [
    { day: 2, amount: 180, category: "Gifts & Donations", merchant: "Etsy", note: "Holiday gifts" },
    { day: 3, amount: 52, category: "Food & Dining", merchant: "Café Mocha", note: "Brunch with friends" },
  ],
];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Builds realistic expenses for the current month and the six before it, never dated after `today`. */
export function buildSampleExpenses(currency: CurrencyCode, today: string): SampleExpense[] {
  const [year, month, day] = today.split("-").map(Number) as [number, number, number];
  const rows: SampleExpense[] = [];
  for (let offset = 0; offset <= 6; offset++) {
    const date = new Date(Date.UTC(year, month - 1 - (6 - offset), 1));
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth() + 1;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const isCurrent = offset === 6;
    // Gentle month-to-month variation so comparisons have something to show.
    const drift = 0.85 + ((offset * 37) % 30) / 100;
    for (const t of [...MONTHLY, ...(EXTRAS[offset] ?? [])]) {
      const d = Math.min(t.day, lastDay);
      if (isCurrent && d > day) continue;
      const fixed = t.category === "Rent & Housing" || t.category === "Entertainment";
      const amount = Math.round(t.amount * (fixed ? 1 : drift) * SCALE[currency] * 100) / 100;
      rows.push({
        spent_on: `${y}-${pad(m)}-${pad(d)}`,
        amount,
        category: t.category,
        merchant: t.merchant,
        note: t.note,
      });
    }
  }
  return rows;
}

/** Same data as a bank-statement CSV, for trying the importer without a file. */
export function sampleStatementCsv(currency: CurrencyCode, today: string): string {
  const rows = buildSampleExpenses(currency, today).slice(-20);
  const lines = ["Date,Description,Amount"];
  for (const r of rows) lines.push(`${r.spent_on},"${r.merchant} - ${r.note}",-${r.amount.toFixed(2)}`);
  return lines.join("\n");
}
