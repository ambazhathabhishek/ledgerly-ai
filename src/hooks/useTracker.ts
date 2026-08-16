import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { fetchDefaultTracker, fetchExpenses, type Expense, type Tracker } from "@/lib/db";

export function useTracker() {
  const { user } = useAuth();
  return useQuery<Tracker | null>({
    queryKey: ["tracker", user?.id],
    queryFn: () => fetchDefaultTracker(user!.id),
    enabled: Boolean(user),
  });
}

export function useExpenses(trackerId: string | undefined) {
  return useQuery<Expense[]>({
    queryKey: ["expenses", trackerId],
    queryFn: () => fetchExpenses(trackerId!),
    enabled: Boolean(trackerId),
  });
}
