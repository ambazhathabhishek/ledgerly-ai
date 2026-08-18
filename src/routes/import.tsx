import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { ImportPanel } from "@/components/ImportPanel";
import { useTracker } from "@/hooks/useTracker";

export const Route = createFileRoute("/import")({
  head: () => ({
    meta: [
      { title: "Import expenses from CSV or Excel — Ledgerly" },
      {
        name: "description",
        content:
          "Upload a CSV or XLSX of expenses, let AI categorize each row, and review everything before saving.",
      },
      { property: "og:title", content: "Import expenses from CSV or Excel — Ledgerly" },
      {
        property: "og:description",
        content: "Bulk-import expenses with AI categorization and a full review step.",
      },
    ],
  }),
  component: ImportPage,
});

function ImportPage() {
  return (
    <AppShell>
      <ImportContent />
    </AppShell>
  );
}

function ImportContent() {
  const { data: tracker } = useTracker();
  if (!tracker) return null;
  return <ImportPanel tracker={tracker} />;
}
