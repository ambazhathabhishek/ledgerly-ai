import { CATEGORIES } from "./ai-prompts";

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
export function ruleKeyFor(input: { merchant?: string | null; text?: string | null }): string | null {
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

/** Best-effort local parse used when the AI is unavailable — never blocks saving. */
export function localParse(text: string): { amount: number; merchant: string | null; note: string } {
  const match = text.match(/(\d+(?:[.,]\d{1,2})?)/);
  const amount = match?.[1] ? Number(match[1].replace(",", ".")) : 0;
  const rest = text
    .replace(/(\d+(?:[.,]\d{1,2})?)/, " ")
    .replace(/[₹$€]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const merchant = rest ? rest.split(" ").slice(0, 2).join(" ") : null;
  return {
    amount,
    merchant: merchant ? merchant.replace(/\b\w/g, (c) => c.toUpperCase()) : null,
    note: rest.slice(0, 60) || text.slice(0, 60),
  };
}
