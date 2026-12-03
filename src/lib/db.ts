import { supabase } from "@/integrations/supabase/client";
import type { CurrencyCode } from "./money";
import { monthKey } from "./money";

export type Tracker = {
  id: string;
  user_id: string;
  name: string;
  currency: CurrencyCode;
  monthly_budget_minor: number | null;
};

export type Expense = {
  id: string;
  tracker_id: string;
  spent_on: string;
  month_key: string;
  amount_minor: number;
  currency: string;
  category: string;
  merchant: string | null;
  note: string | null;
  raw_text: string | null;
  needs_review: boolean;
  suggested_categories: string[];
  was_edited: boolean;
  source: string;
  created_at: string;
};

export async function fetchDefaultTracker(userId: string): Promise<Tracker | null> {
  const { data, error } = await supabase
    .from("trackers")
    .select("id, user_id, name, currency, monthly_budget_minor")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as Tracker | null) ?? null;
}

export async function createTracker(
  userId: string,
  currency: CurrencyCode,
  name = "Personal Expenses",
): Promise<Tracker> {
  const { data, error } = await supabase
    .from("trackers")
    .insert({ user_id: userId, currency, name })
    .select("id, user_id, name, currency, monthly_budget_minor")
    .single();
  if (error) throw error;
  return data as Tracker;
}

export async function updateBudget(trackerId: string, budgetMinor: number | null) {
  const { error } = await supabase
    .from("trackers")
    .update({ monthly_budget_minor: budgetMinor })
    .eq("id", trackerId);
  if (error) throw error;
}

export async function fetchExpenses(trackerId: string): Promise<Expense[]> {
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .eq("tracker_id", trackerId)
    .order("spent_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Expense[];
}

export type NewExpense = {
  tracker_id: string;
  user_id: string;
  spent_on: string;
  amount_minor: number;
  currency: string;
  category: string;
  merchant: string | null;
  note: string | null;
  raw_text: string | null;
  needs_review?: boolean;
  suggested_categories?: string[];
  source?: string;
};

export async function insertExpenses(rows: NewExpense[]) {
  const payload = rows.map((row) => ({ ...row, month_key: monthKey(row.spent_on) }));
  const { error } = await supabase.from("expenses").insert(payload);
  if (error) throw error;
}

export async function updateExpense(
  expense: Expense,
  patch: Partial<Pick<Expense, "amount_minor" | "category" | "merchant" | "note" | "spent_on">>,
) {
  const next = {
    ...patch,
    was_edited: true,
    needs_review: false,
    ...(patch.spent_on ? { month_key: monthKey(patch.spent_on) } : {}),
  };
  const { error } = await supabase.from("expenses").update(next).eq("id", expense.id);

  if (error) throw error;
  await logMonthEvent(expense, "edited");
}

export async function confirmCategory(expenseId: string, category: string) {
  const { error } = await supabase
    .from("expenses")
    .update({ category, needs_review: false, suggested_categories: [] })
    .eq("id", expenseId);
  if (error) throw error;
}

export async function deleteExpense(expense: Expense) {
  const { error } = await supabase.from("expenses").delete().eq("id", expense.id);
  if (error) throw error;
  await logMonthEvent(expense, "deleted");
}

async function logMonthEvent(expense: Expense, eventType: "edited" | "deleted") {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  await supabase.from("month_events").insert({
    tracker_id: expense.tracker_id,
    user_id: data.user.id,
    month_key: expense.month_key,
    event_type: eventType,
  });
}

export async function fetchMonthEvents(trackerId: string, key: string) {
  const { data, error } = await supabase
    .from("month_events")
    .select("event_type")
    .eq("tracker_id", trackerId)
    .eq("month_key", key);
  if (error) throw error;
  return (data ?? []) as { event_type: string }[];
}

/* ---------- Categorization preferences ---------- */

export type CategoryRuleRow = {
  id: string;
  tracker_id: string;
  keyword: string;
  category: string;
};

export async function fetchCategoryRules(trackerId: string): Promise<CategoryRuleRow[]> {
  const { data, error } = await supabase
    .from("category_rules")
    .select("id, tracker_id, keyword, category")
    .eq("tracker_id", trackerId);
  if (error) throw error;
  return (data ?? []) as CategoryRuleRow[];
}

export async function saveCategoryRule(params: {
  trackerId: string;
  userId: string;
  keyword: string;
  category: string;
}) {
  const { error } = await supabase.from("category_rules").upsert(
    {
      tracker_id: params.trackerId,
      user_id: params.userId,
      keyword: params.keyword,
      category: params.category,
    },
    { onConflict: "tracker_id,keyword" },
  );
  if (error) throw error;
}

export async function fetchCustomCategories(trackerId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("custom_categories")
    .select("name")
    .eq("tracker_id", trackerId)
    .order("name");
  if (error) throw error;
  return (data ?? []).map((row) => (row as { name: string }).name);
}

export async function addCustomCategory(trackerId: string, userId: string, name: string) {
  const { error } = await supabase
    .from("custom_categories")
    .upsert({ tracker_id: trackerId, user_id: userId, name }, { onConflict: "tracker_id,name" });
  if (error) throw error;
}

export async function deleteDemoExpenses(trackerId: string) {
  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("tracker_id", trackerId)
    .eq("source", "demo");
  if (error) throw error;
}
