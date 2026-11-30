import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CATEGORIES, EXPENSE_CATEGORIZER_PROMPT, MONTHLY_INSIGHTS_PROMPT } from "./ai-prompts";

const MODEL = "google/gemini-3.5-flash";
const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";

async function callGateway(system: string, user: string, signal?: AbortSignal): Promise<string> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("AI is not configured for this project.");

  const res = await fetch(GATEWAY, {
    method: "POST",
    ...(signal ? { signal } : {}),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (res.status === 429) throw new Error("AI rate limit reached. Please try again in a moment.");
  if (res.status === 402) throw new Error("AI credits exhausted. Add credits to keep using AI.");
  if (!res.ok) throw new Error(`AI request failed (${res.status}).`);

  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = json.choices?.[0]?.message?.content ?? "";
  return content
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
}

export type CategorizedExpense = {
  amount: number;
  currency: string;
  category: string;
  merchant: string | null;
  note: string | null;
  needs_review: boolean;
  suggested_categories: string[];
};

function normalizeCategorized(
  raw: unknown,
  currency: string,
  fallbackNote: string,
): CategorizedExpense {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const allowed = CATEGORIES as readonly string[];
  const category = allowed.includes(String(obj["category"])) ? String(obj["category"]) : "Other";
  const amount = Number(obj["amount"]);
  const suggested = Array.isArray(obj["suggested_categories"])
    ? (obj["suggested_categories"] as unknown[])
        .map(String)
        .filter((c) => allowed.includes(c))
        .slice(0, 3)
    : [];
  const needsReview = Boolean(obj["needs_review"]) || !Number.isFinite(amount) || amount <= 0;
  return {
    amount: Number.isFinite(amount) ? amount : 0,
    currency,
    category,
    merchant: obj["merchant"] ? String(obj["merchant"]) : null,
    note: obj["note"] ? String(obj["note"]) : fallbackNote.slice(0, 60),
    needs_review: needsReview,
    suggested_categories: needsReview && suggested.length === 0 ? ["Other", category] : suggested,
  };
}

export const categorizeExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { text: string; currency: string }) => input)
  .handler(async ({ data }) => {
    const content = await callGateway(
      EXPENSE_CATEGORIZER_PROMPT,
      JSON.stringify({ currency: data.currency, text: data.text }),
      AbortSignal.timeout(4500),
    );
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = {};
    }
    return normalizeCategorized(parsed, data.currency, data.text);
  });

export const categorizeExpenseBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { items: { text: string }[]; currency: string }) => input)
  .handler(async ({ data }) => {
    const results: CategorizedExpense[] = [];
    for (const item of data.items) {
      try {
        const content = await callGateway(
          EXPENSE_CATEGORIZER_PROMPT,
          JSON.stringify({ currency: data.currency, text: item.text }),
        );
        results.push(normalizeCategorized(JSON.parse(content), data.currency, item.text));
      } catch {
        results.push({
          amount: 0,
          currency: data.currency,
          category: "Other",
          merchant: null,
          note: item.text.slice(0, 60),
          needs_review: true,
          suggested_categories: ["Other"],
        });
      }
    }
    return results;
  });

export type MonthlyInsightsResult = {
  month_over_month: { available: boolean; summary: string | null };
  top_spending_areas: { category: string; evidence: string }[];
  tips: string[];
};

export const generateMonthlyInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { payload: unknown }) => input)
  .handler(async ({ data }): Promise<MonthlyInsightsResult> => {
    const content = await callGateway(MONTHLY_INSIGHTS_PROMPT, JSON.stringify(data.payload));
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(content) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
    const mom = (parsed["month_over_month"] ?? {}) as Record<string, unknown>;
    return {
      month_over_month: {
        available: Boolean(mom["available"]),
        summary: mom["summary"] ? String(mom["summary"]) : null,
      },
      top_spending_areas: Array.isArray(parsed["top_spending_areas"])
        ? (parsed["top_spending_areas"] as Record<string, unknown>[]).slice(0, 3).map((a) => ({
            category: String(a["category"] ?? ""),
            evidence: String(a["evidence"] ?? ""),
          }))
        : [],
      tips: Array.isArray(parsed["tips"])
        ? (parsed["tips"] as unknown[]).slice(0, 3).map(String)
        : [],
    };
  });
