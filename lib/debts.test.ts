import { describe, expect, it } from "vitest";
import { isDebtSettled } from "@/lib/debts";
import type { QuickExpenseItem } from "@/types/budget";

const base: QuickExpenseItem = {
  id: "e1",
  user_id: "A",
  category: "food",
  description: "Jantar",
  amount: 90,
  paid_by: "A",
  split_with: ["A", "B", "C"],
  expense_date: "2027-09-10",
  settled: false,
  settled_with: [],
  created_at: "2027-09-10T00:00:00.000Z",
};

describe("isDebtSettled", () => {
  it("não está quitada sem settled_with", () => {
    expect(isDebtSettled(base, "B")).toBe(false);
  });

  it("quita só o devedor que está em settled_with", () => {
    const ex = { ...base, settled_with: ["B"] };
    expect(isDebtSettled(ex, "B")).toBe(true);
    expect(isDebtSettled(ex, "C")).toBe(false);
  });

  it("mantém compatibilidade com o formato antigo settled: true", () => {
    expect(isDebtSettled({ ...base, settled: true }, "C")).toBe(true);
  });
});
