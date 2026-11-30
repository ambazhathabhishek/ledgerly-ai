import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  ChartNoAxesColumnIncreasing,
  FileUp,
  GitCompareArrows,
  LayoutGrid,
  LogOut,
  ReceiptText,
  Settings2,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTracker } from "@/hooks/useTracker";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { AuthScreen } from "./AuthScreen";
import { CurrencySetup } from "./CurrencySetup";
import { cn } from "@/lib/utils";
import { AUTH_ENABLED } from "@/lib/demo";

const NAV = [
  { to: "/", label: "Log", icon: ReceiptText },
  { to: "/import", label: "Import", icon: FileUp },
  { to: "/insights", label: "Insights", icon: LayoutGrid },
  { to: "/compare", label: "Compare", icon: GitCompareArrows },
  { to: "/settings", label: "Settings", icon: Settings2 },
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
      <header className="sticky top-0 z-20 border-b bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto] items-center gap-x-4 px-4 sm:px-7 lg:grid-cols-[1fr_auto_1fr] lg:gap-x-6 lg:px-9">
          <Link
            to="/"
            aria-label="Ledgerly home"
            className="rise-in my-3 inline-flex w-fit items-center gap-2.5 rounded-lg"
          >
            <span className="grid size-10 place-items-center rounded-[0.7rem] bg-primary text-primary-foreground">
              <ChartNoAxesColumnIncreasing size={21} strokeWidth={2.25} />
            </span>
            <span className="font-display text-[1.35rem] font-bold tracking-[-0.055em]">
              Ledgerly
            </span>
          </Link>
          <nav
            aria-label="Primary navigation"
            className="col-span-2 row-start-2 grid min-w-0 grid-cols-5 border-t lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:gap-1 lg:border-0"
          >
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                aria-current={pathname === item.to ? "page" : undefined}
                className={cn(
                  "my-1 flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:px-3 sm:text-sm",
                  pathname === item.to && "bg-secondary text-primary",
                )}
              >
                <item.icon aria-hidden size={15} className="hidden min-[460px]:block" />
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="col-start-2 row-start-1 flex items-center gap-2 justify-self-end lg:col-start-3">
            <span className="rounded-lg border bg-background px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
              {trackerQuery.data.currency}
            </span>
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
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-7 sm:py-10 lg:px-9 lg:py-12">
        {children}
      </main>
    </div>
  );
}
