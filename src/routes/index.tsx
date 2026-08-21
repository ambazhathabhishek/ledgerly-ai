import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { LandingHero } from "@/components/LandingHero";
import { ExpenseEntry } from "@/components/ExpenseEntry";
import { ExpenseLog } from "@/components/ExpenseLog";
import { useTracker } from "@/hooks/useTracker";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ledgerly — Log expenses in plain language" },
      {
        name: "description",
        content:
          "Type an expense the way you'd say it and let AI categorize it. Search, filter and export your log.",
      },
      { property: "og:title", content: "Ledgerly — Log expenses in plain language" },
      {
        property: "og:description",
        content: "Plain-language expense logging with AI categorization and monthly insights.",
      },
    ],
  }),
  component: LogPage,
});

function LogPage() {
  return (
    <AppShell>
      <LogContent />
    </AppShell>
  );
}

function LogContent() {
  const { data: tracker } = useTracker();
  if (!tracker) return null;
  return (
    <>
      <LandingHero />
      <h2 id="log-expense" className="mb-5 scroll-mt-24 text-2xl font-semibold">
        {tracker.name}
        <span className="ml-2 text-sm font-normal text-muted-foreground">{tracker.currency}</span>
      </h2>
      <ExpenseEntry tracker={tracker} />
      <ExpenseLog tracker={tracker} />
    </>
  );
}
