import { ChartNoAxesColumnIncreasing } from "lucide-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { createTracker } from "@/lib/db";
import { CURRENCIES, type CurrencyCode } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CurrencySetup() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [currency, setCurrency] = useState<CurrencyCode>("INR");
  const [busy, setBusy] = useState(false);

  async function start() {
    if (!user) return;
    setBusy(true);
    try {
      await createTracker(user.id, currency);
      await queryClient.invalidateQueries({ queryKey: ["tracker", user.id] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create tracker");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="panel rise-in w-full max-w-lg p-6 sm:p-8">
        <div className="mb-5 flex items-center gap-2.5 font-display text-xl font-bold">
          <span className="grid size-10 place-items-center rounded-lg bg-primary text-white">
            <ChartNoAxesColumnIncreasing size={21} />
          </span>
          Ledgerly
        </div>
        <h1 className="text-3xl font-semibold">Pick your currency</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose the currency for expenses recorded in this tracker.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {CURRENCIES.map((option) => (
            <button
              key={option.code}
              type="button"
              onClick={() => setCurrency(option.code)}
              aria-pressed={currency === option.code}
              className={cn(
                "rounded-xl border border-border bg-secondary/50 p-4 text-left transition-colors hover:border-primary/60",
                currency === option.code && "border-primary bg-primary/10",
              )}
            >
              <span className="numeric text-2xl">{option.symbol}</span>
              <span className="mt-1 block text-sm font-medium">{option.code}</span>
              <span className="block text-xs text-muted-foreground">{option.label}</span>
            </button>
          ))}
        </div>
        <Button className="mt-6 w-full" onClick={start} disabled={busy}>
          Start tracking
        </Button>
      </div>
    </main>
  );
}
