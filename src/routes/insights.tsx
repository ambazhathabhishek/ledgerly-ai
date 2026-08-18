import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { InsightsPanel } from "@/components/InsightsPanel";
import { useTracker } from "@/hooks/useTracker";

export const Route = createFileRoute("/insights")({
  head: () => ({
    meta: [
      { title: "Monthly spending insights — Ledgerly" },
      {
        name: "description",
        content:
          "See category breakdowns, savings against budget, month-over-month trends and grounded AI tips.",
      },
      { property: "og:title", content: "Monthly spending insights — Ledgerly" },
      {
        property: "og:description",
        content: "Category pie chart, savings, trends and three grounded tips for your month.",
      },
    ],
  }),
  component: InsightsPage,
});

function InsightsPage() {
  return (
    <AppShell>
      <InsightsContent />
    </AppShell>
  );
}

function InsightsContent() {
  const { data: tracker } = useTracker();
  if (!tracker) return null;
  return <InsightsPanel tracker={tracker} />;
}
