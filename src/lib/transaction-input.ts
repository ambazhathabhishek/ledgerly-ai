import { CURRENCIES, type CurrencyCode } from "./money";

export function parseAmountMinor(value: unknown, currency: CurrencyCode): number | null {
  if (typeof value === "number") {
    const minor = Math.round(value * 100);
    return Number.isSafeInteger(minor) && Math.abs(value * 100 - minor) < 0.000001 ? minor : null;
  }
  let text = String(value ?? "")
    .trim()
    .replace(/−/g, "-");
  const accountingNegative = /^\(.*\)$/.test(text);
  if (accountingNegative) text = text.slice(1, -1).trim();
  for (const unit of CURRENCIES) {
    if (!text.includes(unit.symbol) && !new RegExp(`\\b${unit.code}\\b`, "i").test(text)) continue;
    if (unit.code !== currency) return null;
    text = text
      .replace(unit.symbol, "")
      .replace(new RegExp(`\\b${unit.code}\\b`, "i"), "")
      .trim();
  }
  const sign = text.startsWith("-") || accountingNegative ? -1 : 1;
  if (accountingNegative && /^[+-]/.test(text)) return null;
  text = text.replace(/^[+-]\s*/, "").replace(/[\u00a0\u202f]/g, " ");
  if (/^[.,]\d{1,2}$/.test(text)) text = `0${text}`;
  if (!/^\d(?:[\d., ]*\d)?$/.test(text)) return null;

  const decimal = text.match(/([.,])(\d{1,2})$/);
  const whole = decimal ? text.slice(0, decimal.index) : text;
  const fraction = decimal?.[2] ?? "";
  const separator = whole.match(/[., ]/)?.[0];
  if (separator) {
    if (decimal?.[1] === separator) return null;
    const groups = whole.split(separator);
    if (groups.some((group) => !/^\d+$/.test(group))) return null;
    if (!decimal && separator === "." && (currency !== "EUR" || groups.length === 2)) return null;
    if (!decimal && separator === "," && currency === "EUR" && groups.length === 2) return null;

    const first = groups[0]!;
    const rest = groups.slice(1);
    const western = first.length <= 3 && rest.every((group) => group.length === 3);
    const indian =
      currency === "INR" &&
      separator === "," &&
      first.length <= 2 &&
      rest.at(-1)?.length === 3 &&
      rest.slice(0, -1).every((group) => group.length === 2);
    if (!western && !indian) return null;
  }
  const minor = Number(whole.replace(/[., ]/g, "") + fraction.padEnd(2, "0"));
  return Number.isSafeInteger(minor) ? sign * minor : null;
}

export function calendarDate(year: number, month: number, day: number): string | null {
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

export function parseStatementDate(value: string): string | null {
  const text = value.trim();
  const iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) return calendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const regional = text.match(/^(\d{1,2})([-/.])(\d{1,2})\2(\d{2}|\d{4})$/);
  if (!regional) return null;
  const first = Number(regional[1]);
  const second = Number(regional[3]);
  if (first <= 12 && second <= 12 && first !== second) return null;
  const year = Number(regional[4]) + (regional[4]?.length === 2 ? 2000 : 0);
  return first > 12 ? calendarDate(year, second, first) : calendarDate(year, first, second);
}

export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
