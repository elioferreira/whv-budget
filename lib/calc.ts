import type { FixedData, MonthEntry, MonthRow } from "@/types/budget";

const MONTH_ABBR = [
  "JAN", "FEV", "MAR", "ABR", "MAI", "JUN",
  "JUL", "AGO", "SET", "OUT", "NOV", "DEZ",
];

export function paydaysInMonth(year: number, monthIndex: number, weekday: number): number {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  let count = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    if (new Date(year, monthIndex, day).getDay() === weekday) count++;
  }
  return count;
}

export function generateMonths(startYear: number, startMonthIndex: number, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(startYear, startMonthIndex + i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

export function formatMonthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTH_ABBR[m - 1]}/${String(y).slice(-2)}`;
}

export function computeWeeklyBase(fixed: FixedData) {
  const gross = Number(fixed.hourly_rate) * Number(fixed.hours_per_week);
  const holidayPay = gross * Number(fixed.holiday_pay_rate);
  const tax = gross * Number(fixed.tax_rate);
  const net = gross + holidayPay - tax;
  return { gross, holidayPay, tax, net };
}

export function computeRows(
  fixed: FixedData,
  months: string[],
  entries: Record<string, MonthEntry>,
): MonthRow[] {
  const base = computeWeeklyBase(fixed);
  let accumulated = 0;
  const rows: MonthRow[] = [];

  for (const month of months) {
    const [y, m] = month.split("-").map(Number);
    const e = entries[month];

    // Começa em 0 se ainda não registrou nenhuma semana no mês
    const weeks = e?.weeks !== undefined && e.weeks !== null ? Number(e.weeks) : 0;

    const gross = base.gross * weeks;
    const holidayPay = base.holidayPay * weeks;
    const tax = base.tax * weeks;
    const net = base.net * weeks;

    const fuel = Number(e?.fuel ?? 0) * weeks;
    const camping = Number(e?.camping ?? 0) * weeks;
    const food = Number(e?.food ?? 0) * weeks;
    const internet = Number(e?.internet ?? 0) * weeks;
    const leisure = Number(e?.leisure ?? 0) * weeks;
    const contingencies = Number(e?.contingencies ?? 0) * weeks;

    const totalExpenses = fuel + camping + food + internet + leisure + contingencies;
    const savings = net - totalExpenses;
    accumulated += savings;

    rows.push({
      month,
      label: formatMonthLabel(month),
      weeks,
      gross,
      holidayPay,
      tax,
      net,
      fuel,
      camping,
      food,
      internet,
      leisure,
      contingencies,
      totalExpenses,
      savings,
      accumulated,
    });
  }

  return rows;
}

export const MONTHS = generateMonths(2027, 8, 13); // SET/27 até SET/28