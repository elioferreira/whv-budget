import type {
  FixedData,
  GroupMember,
  MonthEntry,
  QuickCategoryKey,
  QuickExpenseItem,
} from "@/types/budget";
import { memberDisplayName } from "@/lib/members";
import { DEFAULT_FIXED } from "@/lib/defaults";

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

/** Lê e valida um arquivo de backup JSON gerado pelo app. */
export function parseBackupJson(text: string): BackupPayload {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("O arquivo não é um JSON válido.");
  }
  if (!raw || typeof raw !== "object") {
    throw new Error("Arquivo de backup inválido.");
  }
  const obj = raw as Record<string, unknown>;
  const fixedRaw = obj.fixed as Record<string, unknown> | undefined;
  if (!fixedRaw || typeof fixedRaw !== "object" || Array.isArray(fixedRaw)) {
    throw new Error("Backup sem os dados fixos (fixed).");
  }

  const num = (v: unknown, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const fixed: FixedData = {
    hourly_rate: num(fixedRaw.hourly_rate, DEFAULT_FIXED.hourly_rate),
    hours_per_week: num(fixedRaw.hours_per_week, DEFAULT_FIXED.hours_per_week),
    holiday_pay_rate: num(fixedRaw.holiday_pay_rate, DEFAULT_FIXED.holiday_pay_rate),
    tax_rate: num(fixedRaw.tax_rate, DEFAULT_FIXED.tax_rate),
    exchange_rate: num(fixedRaw.exchange_rate, DEFAULT_FIXED.exchange_rate),
    payday_weekday: num(fixedRaw.payday_weekday, DEFAULT_FIXED.payday_weekday),
  };

  const entries: MonthEntry[] = (Array.isArray(obj.entries) ? obj.entries : [])
    .filter((e): e is Record<string, unknown> => !!e && typeof e === "object")
    .filter((e) => /^\d{4}-\d{2}$/.test(String(e.month ?? "")))
    .map((e) => {
      const entry: MonthEntry = {
        month: String(e.month),
        weeks: num(e.weeks, 0),
        fuel: num(e.fuel, 0),
        camping: num(e.camping, 0),
        food: num(e.food, 0),
        internet: num(e.internet, 0),
        leisure: num(e.leisure, 0),
        contingencies: num(e.contingencies, 0),
      };
      if (e.acc_gross !== undefined && e.acc_gross !== null) entry.acc_gross = num(e.acc_gross, 0);
      if (e.acc_holiday_pay !== undefined && e.acc_holiday_pay !== null) entry.acc_holiday_pay = num(e.acc_holiday_pay, 0);
      if (e.acc_tax !== undefined && e.acc_tax !== null) entry.acc_tax = num(e.acc_tax, 0);
      if (e.acc_net !== undefined && e.acc_net !== null) entry.acc_net = num(e.acc_net, 0);
      return entry;
    });

  const quickExpenses: QuickExpenseItem[] = (Array.isArray(obj.quickExpenses) ? obj.quickExpenses : [])
    .filter((ex): ex is Record<string, unknown> => !!ex && typeof ex === "object")
    .filter((ex) => String(ex.category ?? "") in CATEGORY_LABELS)
    .filter((ex) => Number(ex.amount) > 0)
    .map((ex) => ({
      id: String(ex.id ?? crypto.randomUUID()),
      user_id: String(ex.user_id ?? ""),
      category: ex.category as QuickCategoryKey,
      description: String(ex.description ?? ""),
      amount: Number(ex.amount),
      paid_by: String(ex.paid_by ?? ex.user_id ?? ""),
      split_with: Array.isArray(ex.split_with) ? ex.split_with.map(String) : [],
      expense_date: String(ex.expense_date ?? ""),
      settled: Boolean(ex.settled),
      settled_with: Array.isArray(ex.settled_with) ? ex.settled_with.map(String) : [],
      created_at: String(ex.created_at ?? new Date().toISOString()),
    }));

  return {
    exportedAt: String(obj.exportedAt ?? ""),
    userId: String(obj.userId ?? ""),
    fixed,
    entries,
    quickExpenses,
  };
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
