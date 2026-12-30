import type {
  FixedData,
  GroupMember,
  MonthEntry,
  QuickCategoryKey,
  QuickExpenseItem,
} from "@/types/budget";
import { memberDisplayName } from "@/lib/members";

const CATEGORY_LABELS: Record<QuickCategoryKey, string> = {
  fuel: "Combustível",
  camping: "Campings",
  food: "Alimentação",
  internet: "Internet",
  leisure: "Lazer",
  contingencies: "Imprevistos",
};

/** Protege células de texto contra fórmulas do Excel e escapa o CSV. */
export function csvCell(value: string | number | boolean | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  if (/[;"\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

const csvDecimal = (n: number) => (Number(n) || 0).toFixed(2).replace(".", ",");

export type BackupPayload = {
  exportedAt: string;
  userId: string;
  fixed: FixedData;
  entries: MonthEntry[];
  quickExpenses: QuickExpenseItem[];
};

export function buildBackupJson(
  userId: string,
  fixed: FixedData,
  entries: Record<string, MonthEntry>,
  quickExpenses: QuickExpenseItem[],
  exportedAt: string = new Date().toISOString(),
): string {
  const payload: BackupPayload = {
    exportedAt,
    userId,
    fixed,
    entries: Object.values(entries),
    quickExpenses,
  };
  return JSON.stringify(payload, null, 2);
}

/** CSV dos gastos anotados e das dívidas com amigos. Separador ";" para abrir no Excel em pt-BR. */
export function quickExpensesCsv(
  expenses: QuickExpenseItem[],
  members: GroupMember[],
): string {
  const nameOf = (id: string) => {
    const m = members.find((x) => x.id === id);
    return m ? memberDisplayName(m) : "Alguém";
  };

  const header = [
    "Data",
    "Categoria",
    "Descrição",
    "Valor (NZD)",
    "Pago por",
    "Dividido com",
    "Quitado",
    "Quitado com",
  ].join(";");

  const lines = expenses.map((ex) => {
    const date = ex.expense_date || ex.created_at?.slice(0, 10) || "";
    const splitWith = (ex.split_with ?? []).map(nameOf).join(", ");
    const settledWith = (ex.settled_with ?? []).map(nameOf).join(", ");
    return [
      csvCell(date),
      csvCell(CATEGORY_LABELS[ex.category] ?? ex.category),
      csvCell(ex.description),
      csvCell(csvDecimal(ex.amount)),
      csvCell(nameOf(ex.paid_by)),
      csvCell(splitWith),
      csvCell(ex.settled ? "Sim" : "Não"),
      csvCell(settledWith),
    ].join(";");
  });

  return [header, ...lines].join("\n");
}

/** Dispara o download de um arquivo de texto no navegador. */
export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
