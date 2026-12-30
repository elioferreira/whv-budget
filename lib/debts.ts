import type { QuickExpenseItem } from "@/types/budget";

/**
 * A dívida de um participante (devedor) com quem pagou o gasto só está
 * quitada quando esse devedor está em `settled_with` (ou o gasto inteiro
 * foi marcado como `settled`, formato antigo).
 */
export function isDebtSettled(
  expense: QuickExpenseItem,
  debtorId: string,
): boolean {
  if (expense.settled) return true;
  return Array.isArray(expense.settled_with)
    ? expense.settled_with.includes(debtorId)
    : false;
}
