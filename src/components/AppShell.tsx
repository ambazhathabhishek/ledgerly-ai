import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { LogOut, Wallet } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTracker } from "@/hooks/useTracker";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AuthScreen } from "./AuthScreen";
import { CurrencySetup } from "./CurrencySetup";
import { cn } from "@/lib/utils";
import { AUTH_ENABLED } from "@/lib/demo";

const NAV = [
  { to: "/", label: "Log" },
  { to: "/import", label: "Import" },
  { to: "/insights", label: "Insights" },
  { to: "/compare", label: "Compare" },
  { to: "/settings", label: "Settings" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const trackerQuery = useTracker();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center text-muted-foreground">
        Loading…
      </main>
    );
  }

  if (!user && AUTH_ENABLED) return <AuthScreen />;

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center text-muted-foreground">
        Starting demo…
      </main>
    );
  }

  if (trackerQuery.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center text-muted-foreground">
        Opening your tracker…
      </main>
    );
  }

  if (!trackerQuery.data) return <CurrencySetup />;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Wallet className="size-4" />
            </span>
            <span className="font-display text-lg font-semibold">Ledgerly</span>
          </Link>
          <nav className="ml-auto flex items-center gap-1 rounded-full border border-border bg-secondary/60 p-1">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                  pathname === item.to && "bg-primary text-primary-foreground hover:text-primary-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          {AUTH_ENABLED && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sign out"
              onClick={() => supabase.auth.signOut()}
            >
              <LogOut className="size-4" />
            </Button>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
