export type CurrencyCode = "INR" | "EUR" | "USD";

export const CURRENCIES: { code: CurrencyCode; label: string; symbol: string }[] = [
  { code: "INR", label: "Indian Rupee", symbol: "₹" },
  { code: "EUR", label: "Euro", symbol: "€" },
  { code: "USD", label: "US Dollar", symbol: "$" },
];

/** All money math uses integer minor units (paise / cents). Never float arithmetic. */
export function toMinor(amount: number | string): number {
  const value = typeof amount === "string" ? Number(amount.replace(/[^0-9.\-]/g, "")) : amount;
  if (!Number.isFinite(value)) return 0;
  // Round on the string representation to dodge float representation errors.
  return Math.round(Number((value * 100).toFixed(4)));
}

export function fromMinor(minor: number): number {
  return minor / 100;
}

export function formatMoney(minor: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(fromMinor(minor));
}

export function sumMinor(values: number[]): number {
  return values.reduce((acc, value) => acc + Math.round(value), 0);
}

/** Percentage with one decimal, computed from integer minor units. */
export function percentOf(part: number, whole: number): number {
  if (whole === 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

export function monthKey(date: Date | string): string {
  const d = typeof date === "string" ? new Date(`${date}T00:00:00Z`) : date;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function previousMonthKey(key: string): string {
  const [year, month] = key.split("-").map(Number);
  const d = new Date(Date.UTC(year!, (month ?? 1) - 2, 1));
  return monthKey(d);
}

export function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year!, (month ?? 1) - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
