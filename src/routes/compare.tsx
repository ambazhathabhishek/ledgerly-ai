import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { ComparePanel } from "@/components/ComparePanel";
import { useTracker } from "@/hooks/useTracker";

export const Route = createFileRoute("/compare")({
  head: () => ({
    meta: [
      { title: "Compare months — QuickCat" },
      {
        name: "description",
        content:
          "Compare two months side by side: totals, category-by-category changes and percentage movements.",
      },
      { property: "og:title", content: "Compare months — QuickCat" },
      {
        property: "og:description",
        content: "Month-to-month spending comparison with charts and percentage changes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ComparePage,
});

function ComparePage() {
  return (
    <AppShell>
      <CompareContent />
    </AppShell>
  );
}

function CompareContent() {
  const { data: tracker } = useTracker();
  if (!tracker) return null;
  return <ComparePanel tracker={tracker} />;
}
