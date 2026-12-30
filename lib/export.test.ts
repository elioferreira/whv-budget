import { describe, expect, it } from "vitest";
import { buildBackupJson, csvCell, quickExpensesCsv } from "@/lib/export";
import { DEFAULT_FIXED } from "@/lib/defaults";
import type { GroupMember, QuickExpenseItem } from "@/types/budget";

const members: GroupMember[] = [
  { id: "u1", name: "Elielton", email: "e@x.com", revtag: "@elielton" },
  { id: "u2", name: "Kamille", email: "k@x.com" },
];

const expenses: QuickExpenseItem[] = [
  {
    id: "q1",
    user_id: "u1",
    category: "food",
    description: "Mercado; com \"aspas\"",
    amount: 120.5,
    paid_by: "u1",
    split_with: ["u2"],
    expense_date: "2026-12-30",
    settled: false,
    settled_with: [],
    created_at: "2026-12-30T10:00:00.000Z",
  },
];

describe("export", () => {
  it("monta o backup JSON com fixos, meses e gastos", () => {
    const json = JSON.parse(
      buildBackupJson(
        "u1",
        DEFAULT_FIXED,
        { "2026-12": { month: "2026-12", weeks: 1, fuel: 1, camping: 2, food: 3, internet: 4, leisure: 5, contingencies: 6 } },
        expenses,
        "2026-12-30T12:00:00.000Z",
      ),
    );
    expect(json.userId).toBe("u1");
    expect(json.entries).toHaveLength(1);
    expect(json.quickExpenses).toHaveLength(1);
    expect(json.exportedAt).toBe("2026-12-30T12:00:00.000Z");
  });

  it("gera CSV com nomes dos membros e vírgula decimal", () => {
    const csv = quickExpensesCsv(expenses, members);
    const lines = csv.split("\n");
    expect(lines[0]).toContain("Valor (NZD)");
    expect(lines[1]).toContain("120,50");
    expect(lines[1]).toContain("Elielton");
    expect(lines[1]).toContain("Kamille");
    expect(lines[1]).toContain('"Mercado; com ""aspas"""');
  });

  it("protege contra fórmulas e escapa células", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell(10)).toBe("10");
  });
});
