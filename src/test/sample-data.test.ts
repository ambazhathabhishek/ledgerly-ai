import { describe, expect, it } from "vitest";
import { buildSampleExpenses } from "@/lib/sample-data";

describe("buildSampleExpenses", () => {
  it("covers June through December when today is in December", () => {
    const rows = buildSampleExpenses("USD", "2026-12-03");
    const months = new Set(rows.map((r) => r.spent_on.slice(0, 7)));
    expect([...months].sort()).toEqual([
      "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12",
    ]);
  });
  it("never dates an expense after today", () => {
    const rows = buildSampleExpenses("INR", "2026-12-03");
    expect(rows.every((r) => r.spent_on <= "2026-12-03")).toBe(true);
  });
});
