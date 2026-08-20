import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  addCustomCategory,
  fetchCategoryRules,
  fetchCustomCategories,
  saveCategoryRule,
  type CategoryRuleRow,
} from "@/lib/db";
import { DEFAULT_CATEGORIES } from "@/lib/categories";
import { useAuth } from "./useAuth";

export function useCategoryRules(trackerId: string | undefined) {
  return useQuery<CategoryRuleRow[]>({
    queryKey: ["category-rules", trackerId],
    queryFn: () => fetchCategoryRules(trackerId!),
    enabled: Boolean(trackerId),
  });
}

export function useCustomCategories(trackerId: string | undefined) {
  return useQuery<string[]>({
    queryKey: ["custom-categories", trackerId],
    queryFn: () => fetchCustomCategories(trackerId!),
    enabled: Boolean(trackerId),
  });
}

/** Default categories plus any the user created, de-duplicated and ordered. */
export function useAllCategories(trackerId: string | undefined) {
  const custom = useCustomCategories(trackerId);
  const list = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    for (const name of custom.data ?? []) set.add(name);
    const all = [...set];
    // Keep "Other" last.
    return [...all.filter((c) => c !== "Other").sort(), "Other"];
  }, [custom.data]);
  return { categories: list, isLoading: custom.isLoading };
}

export function useCategoryMutations(trackerId: string | undefined) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return {
    async createCategory(name: string) {
      if (!trackerId || !user) return;
      await addCustomCategory(trackerId, user.id, name.trim());
      await queryClient.invalidateQueries({ queryKey: ["custom-categories", trackerId] });
    },
    async rememberRule(keyword: string, category: string) {
      if (!trackerId || !user || !keyword) return;
      await saveCategoryRule({ trackerId, userId: user.id, keyword, category });
      await queryClient.invalidateQueries({ queryKey: ["category-rules", trackerId] });
    },
  };
}
