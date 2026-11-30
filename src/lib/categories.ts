import { CATEGORIES } from "./ai-prompts";
import { CURRENCIES, type CurrencyCode } from "./money";
import { parseAmountMinor } from "./transaction-input";

export const DEFAULT_CATEGORIES: string[] = [...CATEGORIES];

/** Deterministic merchant/keyword mapping — applied before the AI result. */
export const KEYWORD_MAP: { keyword: string; category: string }[] = [
  // Groceries
  { keyword: "bigbasket", category: "Groceries" },
  { keyword: "big basket", category: "Groceries" },
  { keyword: "dmart", category: "Groceries" },
  { keyword: "d-mart", category: "Groceries" },
  { keyword: "supermarket", category: "Groceries" },
  { keyword: "super market", category: "Groceries" },
  { keyword: "grocery", category: "Groceries" },
  { keyword: "groceries", category: "Groceries" },
  { keyword: "kirana", category: "Groceries" },
  { keyword: "vegetables", category: "Groceries" },
  { keyword: "veggies", category: "Groceries" },
  { keyword: "blinkit", category: "Groceries" },
  { keyword: "zepto", category: "Groceries" },
  { keyword: "instamart", category: "Groceries" },
  { keyword: "reliance fresh", category: "Groceries" },
  { keyword: "more supermarket", category: "Groceries" },
  { keyword: "spencer", category: "Groceries" },
  { keyword: "milk", category: "Groceries" },
  // Food & Dining
  { keyword: "zomato", category: "Food & Dining" },
  { keyword: "swiggy", category: "Food & Dining" },
  { keyword: "restaurant", category: "Food & Dining" },
  { keyword: "cafe", category: "Food & Dining" },
  { keyword: "coffee", category: "Food & Dining" },
  { keyword: "starbucks", category: "Food & Dining" },
  { keyword: "dinner", category: "Food & Dining" },
  { keyword: "lunch", category: "Food & Dining" },
  { keyword: "breakfast", category: "Food & Dining" },
  { keyword: "pizza", category: "Food & Dining" },
  { keyword: "dominos", category: "Food & Dining" },
  { keyword: "mcdonald", category: "Food & Dining" },
  // Transport
  { keyword: "uber", category: "Transport" },
  { keyword: "ola", category: "Transport" },
  { keyword: "rapido", category: "Transport" },
  { keyword: "petrol", category: "Transport" },
  { keyword: "fuel", category: "Transport" },
  { keyword: "diesel", category: "Transport" },
  { keyword: "metro", category: "Transport" },
  { keyword: "auto rickshaw", category: "Transport" },
  { keyword: "cab", category: "Transport" },
  // Shopping
  { keyword: "amazon", category: "Shopping" },
  { keyword: "flipkart", category: "Shopping" },
  { keyword: "myntra", category: "Shopping" },
  { keyword: "store", category: "Shopping" },
  { keyword: "mall", category: "Shopping" },
  // Bills
  { keyword: "electricity", category: "Bills & Utilities" },
  { keyword: "broadband", category: "Bills & Utilities" },
  { keyword: "wifi", category: "Bills & Utilities" },
  { keyword: "recharge", category: "Bills & Utilities" },
  { keyword: "gas bill", category: "Bills & Utilities" },
  // Health
  { keyword: "pharmacy", category: "Health" },
  { keyword: "medicine", category: "Health" },
  { keyword: "apollo", category: "Health" },
  { keyword: "hospital", category: "Health" },
  { keyword: "doctor", category: "Health" },
  // Entertainment
  { keyword: "netflix", category: "Entertainment" },
  { keyword: "spotify", category: "Entertainment" },
  { keyword: "movie", category: "Entertainment" },
  { keyword: "cinema", category: "Entertainment" },
  { keyword: "pvr", category: "Entertainment" },
  // Rent
  { keyword: "rent", category: "Rent & Housing" },
  { keyword: "maintenance", category: "Rent & Housing" },
];

export type CategoryRule = {
  id: string;
  tracker_id: string;
  keyword: string;
  category: string;
};

export function normalizeKeyword(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** The keyword a correction should be remembered under. */
export function ruleKeyFor(input: {
  merchant?: string | null;
  text?: string | null;
}): string | null {
  const merchant = input.merchant?.trim();
  if (merchant) return normalizeKeyword(merchant);
  const text = input.text?.trim();
  if (!text) return null;
  const words = normalizeKeyword(text)
    .replace(/[0-9₹$€.,]/g, " ")
    .split(" ")
    .filter((w) => w.length > 2);
  return words.slice(0, 2).join(" ") || null;
}

export type ResolvedCategory = {
  category: string;
  source: "rule" | "keyword" | "ai" | "fallback";
  needsConfirmation: boolean;
};

/**
 * Categorization priority:
 * 1. user-defined rule  2. built-in merchant/keyword map  3. AI  4. "Other"
 */
export function resolveCategory(params: {
  text: string;
  merchant?: string | null;
  aiCategory?: string | null;
  aiConfident?: boolean;
  rules: CategoryRule[];
}): ResolvedCategory {
  const haystack = normalizeKeyword(`${params.merchant ?? ""} ${params.text}`);

  const matching = params.rules
    .filter((rule) => rule.keyword && haystack.includes(rule.keyword))
    .sort((a, b) => b.keyword.length - a.keyword.length);
  if (matching.length > 0 && matching[0]) {
    return { category: matching[0].category, source: "rule", needsConfirmation: false };
  }

  const mapped = KEYWORD_MAP.filter((entry) => haystack.includes(entry.keyword)).sort(
    (a, b) => b.keyword.length - a.keyword.length,
  );
  if (mapped.length > 0 && mapped[0]) {
    return { category: mapped[0].category, source: "keyword", needsConfirmation: false };
  }

  if (params.aiCategory) {
    return {
      category: params.aiCategory,
      source: "ai",
      needsConfirmation: params.aiConfident === false,
    };
  }

  return { category: "Other", source: "fallback", needsConfirmation: true };
}

/** Deterministic backup for amount and merchant extraction. */
export function localParse(text: string, currency: CurrencyCode) {
  const withoutDates = text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ");
  const token =
    /(?:[+−-]\s*)?(?:\b(?:EUR|USD|INR)\b\s*|[₹$€]\s*)?(?:[+−-]\s*)?(?:\d+(?:[.,]\d+|[ \u00a0\u202f]\d{3}\b)*|[.,]\d+)(?:\s*(?:[₹$€]|\b(?:EUR|USD|INR)\b))?/gi;
  const candidates = [...withoutDates.matchAll(token)];
  const marked = candidates.filter(([item]) => /[₹$€]|\b(?:EUR|USD|INR)\b/i.test(item));
  const amounts = marked.length ? marked : candidates;
  const match = amounts[0];
  const amountMinor = match && amounts.length === 1 ? parseAmountMinor(match[0], currency) : null;
  const rest = (match ? withoutDates.replace(match[0], " ") : withoutDates)
    .replace(/\s+/g, " ")
    .trim();
  const named = rest.match(
    /\b(?:at|from)\s+(.+?)(?=\s+(?:yesterday|today|for|on|with)\b|[.!?]?$)/i,
  )?.[1];
  const merchant =
    named ||
    rest
      .replace(/^(?:spent|paid|bought)\s+/i, "")
      .split(" ")
      .slice(0, 2)
      .join(" ");
  return {
    amountMinor,
    hasAmount: amounts.length > 0,
    currencyMismatch: CURRENCIES.some(
      ({ code, symbol }) =>
        code !== currency &&
        (withoutDates.includes(symbol) || new RegExp(`\\b${code}\\b`, "i").test(withoutDates)),
    ),
    merchant: merchant ? merchant.replace(/\b\w/g, (c) => c.toUpperCase()) : null,
    note: rest.slice(0, 60) || text.slice(0, 60),
  };
}
