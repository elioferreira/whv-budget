"use client";

import { Check, Fuel, Tent, ShoppingCart, Wifi, Sparkles, Package, ArrowDownToLine } from "lucide-react";
import { formatMonthLabel, MONTHS } from "@/lib/calc";
import NumberInput from "@/components/NumberInput";

const numberBR = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatNzd = (v: number) => `$ ${numberBR.format(Number(v) || 0)}`;

export type ExpenseKey =
  | "fuel"
  | "camping"
  | "food"
  | "internet"
  | "leisure"
  | "contingencies";

export type ExpenseDraft = Record<ExpenseKey, number>;

export const EXPENSE_FIELDS: {
  key: ExpenseKey;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "fuel", label: "Combustível", Icon: Fuel },
  { key: "camping", label: "Campings / Estacionamento", Icon: Tent },
  { key: "food", label: "Alimentação", Icon: ShoppingCart },
  { key: "internet", label: "Internet", Icon: Wifi },
  { key: "leisure", label: "Lazer / Passeios", Icon: Sparkles },
  { key: "contingencies", label: "Imprevistos / outros", Icon: Package },
];

type WeekEarnings = {
  hourly_rate: number;
  hours_per_week: number;
  holiday_pay_rate: number;
  tax_rate: number;
};

type WeekBase = {
  gross: number;
  holidayPay: number;
  tax: number;
  net: number;
};

type Props = {
  selectedMonth: string;
  onSelectMonth: (month: string) => void;
  monthLabelNow: string;
  activeWeek: number;
  calendarFridays: number;
  registeredWeeks: number;
  isMonthComplete: boolean;
  nextMonth: string | null;
  weekEarnings: WeekEarnings;
  updateWeekEarning: (field: keyof WeekEarnings, value: number) => void;
  weekBase: WeekBase;
  weeklyNet: number;
  weeklyExpenseSum: number;
  weeklySavings: number;
  pendingQuickCount: number;
  onBringPending: () => void;
  draft: ExpenseDraft;
  updateDraft: (field: ExpenseKey, value: number) => void;
  registerWeek: () => void;
  closeMonthAndAdvance: () => void;
  monthNet: number;
  monthExpenses: number;
  monthSavings: number;
};

export default function WeeksPanel({
  selectedMonth,
  onSelectMonth,
  monthLabelNow,
  activeWeek,
  calendarFridays,
  registeredWeeks,
  isMonthComplete,
  nextMonth,
  weekEarnings,
  updateWeekEarning,
  weekBase,
  weeklyNet,
  weeklyExpenseSum,
  weeklySavings,
  pendingQuickCount,
  onBringPending,
  draft,
  updateDraft,
  registerWeek,
  closeMonthAndAdvance,
  monthNet,
  monthExpenses,
  monthSavings,
}: Props) {
  return (
    <div className="space-y-4">
      <section
        className="whv-week-earnings rounded-3xl p-4 space-y-3.5"
        style={{
          background:
            "linear-gradient(180deg, rgba(13, 102, 95, 0.28) 0%, rgba(9, 9, 11, 0.96) 45%, #09090b 100%)",
          border: "1px solid rgba(45, 212, 191, 0.28)",
          boxShadow: "0 0 28px rgba(20, 184, 166, 0.08)",
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-teal-400">
              SEMANAS
            </h1>
            <p className="mt-0.5 text-[11px] font-medium text-zinc-400">
              {monthLabelNow} · Semana {activeWeek} de {calendarFridays}
            </p>
          </div>

          <div className="relative">
            <select
              value={selectedMonth}
              onChange={(e) => onSelectMonth(e.target.value)}
              className="appearance-none rounded-xl border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 pr-6 text-[11px] font-bold text-white focus:border-teal-500 focus:outline-none"
            >
              {MONTHS.map((m) => (
                <option key={m} value={m} className="bg-zinc-900 text-zinc-100">
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-zinc-400">
              ⌄
            </span>
          </div>
        </div>

        <div className="border-t border-teal-500/20" />

        <div className="space-y-2.5">
          <div>
            <h2 className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-zinc-300">
              GANHOS DA SEMANA
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Edite conforme trabalhou nesta semana
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-[#0a0a0c] px-3.5 py-2.5">
            <span className="text-[12.5px] font-semibold text-white">
              Salário por hora
            </span>
            <div className="flex items-center gap-1.5">
              <NumberInput
                value={weekEarnings.hourly_rate}
                onChange={(v) => updateWeekEarning("hourly_rate", v)}
                mode="currency"
                className="w-20 bg-transparent text-right text-sm font-bold tabular-nums text-white focus:outline-none"
              />
              <span className="text-[11px] font-medium text-zinc-500">$</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-[#0a0a0c] px-3.5 py-2.5">
            <span className="text-[12.5px] font-semibold text-white">
              Horas na semana
            </span>
            <div className="flex items-center gap-1.5">
              <NumberInput
                value={weekEarnings.hours_per_week}
                onChange={(v) => updateWeekEarning("hours_per_week", v)}
                mode="integer"
                className="w-20 bg-transparent text-right text-sm font-bold tabular-nums text-white focus:outline-none"
              />
              <span className="text-[11px] font-medium text-zinc-500">h</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-[#0a0a0c] px-3.5 py-2.5">
            <span className="text-[12.5px] font-semibold text-white">
              Holiday Pay
            </span>
            <div className="flex items-center gap-1.5">
              <NumberInput
                value={Number((weekEarnings.holiday_pay_rate * 100).toFixed(2))}
                onChange={(v) => updateWeekEarning("holiday_pay_rate", v / 100)}
                mode="percent"
                className="w-20 bg-transparent text-right text-sm font-bold tabular-nums text-white focus:outline-none"
              />
              <span className="text-[11px] font-medium text-zinc-500">%</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-[#0a0a0c] px-3.5 py-2.5">
            <span className="text-[12.5px] font-semibold text-white">
              Imposto
            </span>
            <div className="flex items-center gap-1.5">
              <NumberInput
                value={Number((weekEarnings.tax_rate * 100).toFixed(2))}
                onChange={(v) => updateWeekEarning("tax_rate", v / 100)}
                mode="percent"
                className="w-20 bg-transparent text-right text-sm font-bold tabular-nums text-white focus:outline-none"
              />
              <span className="text-[11px] font-medium text-zinc-500">%</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-teal-500/20 bg-zinc-950/80 p-3.5 space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                Bruto
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[11px] font-bold tabular-nums text-zinc-200">
                {formatNzd(weekBase.gross)}
              </p>
            </div>
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                Holiday
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[11px] font-bold tabular-nums text-sky-400">
                +{formatNzd(weekBase.holidayPay)}
              </p>
            </div>
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                Imposto
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[11px] font-bold tabular-nums text-red-400">
                -{formatNzd(weekBase.tax)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2">
            <span className="text-xs font-bold text-white">
              Líquido da semana
            </span>
            <span className="whitespace-nowrap text-lg font-black tabular-nums text-sky-300">
              {formatNzd(weeklyNet)}
            </span>
          </div>
        </div>
      </section>

      <section
        className="whv-week-expenses rounded-3xl p-4 space-y-3"
        style={{
          background:
            "linear-gradient(180deg, rgba(127, 29, 29, 0.24) 0%, rgba(20, 10, 10, 0.96) 45%, #09090b 100%)",
          border: "1px solid rgba(248, 113, 113, 0.28)",
          boxShadow: "0 0 28px rgba(239, 68, 68, 0.08)",
        }}
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
            <h2 className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-zinc-300">
              GASTOS DA SEMANA
            </h2>
            {pendingQuickCount > 0 && (
              <button
                type="button"
                onClick={onBringPending}
                className="whv-bring-btn inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl px-2 py-1 text-[10px] font-bold leading-none text-red-200 transition hover:brightness-125"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(127, 29, 29, 0.24) 0%, rgba(20, 10, 10, 0.96) 45%, #09090b 100%)",
                  border: "1px solid rgba(248, 113, 113, 0.28)",
                  boxShadow: "0 0 28px rgba(239, 68, 68, 0.08)",
                }}
              >
                <ArrowDownToLine className="h-3 w-3 shrink-0" />
                {pendingQuickCount === 1
                  ? "Trazer 1 gasto anotado"
                  : `Trazer ${pendingQuickCount} gastos anotados`}
              </button>
            )}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">
            Preencha aqui ou traga os gastos anotados
          </p>
        </div>

        <div className="space-y-2">
          {EXPENSE_FIELDS.map((f) => {
            const Icon = f.Icon;
            return (
              <div
                key={f.key}
                className="flex items-center justify-between gap-3 rounded-2xl border border-red-500/15 bg-[#0a0a0c] px-3.5 py-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5 text-zinc-200">
                  <Icon className="h-4 w-4 shrink-0 text-red-300/70" />
                  <span className="truncate text-[12.5px] font-medium">
                    {f.label}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <NumberInput
                    value={Number(draft[f.key] || 0)}
                    onChange={(v) => updateDraft(f.key, v)}
                    mode="currency"
                    disabled={isMonthComplete}
                    className="w-20 bg-transparent text-right text-sm font-bold tabular-nums text-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                  />
                  <span className="text-[11px] font-medium text-zinc-500">$</span>
                </div>
              </div>
            );
          })}
        </div>

        <div
          className="flex items-center justify-between rounded-2xl px-4 py-3"
          style={{
            background: "rgba(239, 68, 68, 0.12)",
            border: "1px solid rgba(248, 113, 113, 0.35)",
          }}
        >
          <span className="text-xs font-bold text-red-200">
            Total de gastos da semana
          </span>
          <span className="whitespace-nowrap text-base font-black tabular-nums text-red-200">
            {formatNzd(weeklyExpenseSum)}
          </span>
        </div>
      </section>

      <section
        className="whv-week-savings rounded-3xl p-4"
        style={{
          background:
            "linear-gradient(135deg, rgba(13, 148, 136, 0.10) 0%, rgba(9, 9, 11, 0.96) 55%, #09090b 100%)",
          border: "1px solid rgba(45, 212, 191, 0.22)",
          boxShadow: "0 0 18px rgba(20, 184, 166, 0.06)",
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-emerald-300">
              ECONOMIZADO NA SEMANA
            </p>
            <p className="mt-0.5 text-[10px] text-zinc-500">
              Líquido {formatNzd(weeklyNet)} − Gastos{" "}
              {formatNzd(weeklyExpenseSum)}
            </p>
          </div>
          <p className="whitespace-nowrap text-lg font-black tabular-nums text-emerald-300">
            {formatNzd(weeklySavings)}
          </p>
        </div>
      </section>

      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-[0.1em] text-zinc-300">
            RESUMO DO MÊS · {monthLabelNow}
          </h2>
          <span className="rounded-full border border-zinc-800 bg-zinc-950 px-2.5 py-0.5 text-[11px] font-bold text-white">
            {registeredWeeks}/{calendarFridays}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
              Líquido
            </p>
            <p className="mt-1 whitespace-nowrap text-xs font-bold tabular-nums text-sky-400 sm:text-sm">
              {formatNzd(monthNet)}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
              Gastos
            </p>
            <p className="mt-1 whitespace-nowrap text-xs font-bold tabular-nums text-red-400 sm:text-sm">
              {formatNzd(monthExpenses)}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
            <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
              Economia
            </p>
            <p className="mt-1 whitespace-nowrap text-xs font-bold tabular-nums text-emerald-400 sm:text-sm">
              {formatNzd(monthSavings)}
            </p>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <button
            onClick={registerWeek}
            disabled={isMonthComplete}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-zinc-700/80 bg-zinc-950/80 px-3 text-xs font-bold text-zinc-100 transition hover:border-teal-500/50 hover:bg-zinc-900 focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Check className="h-4 w-4 text-teal-400" />
            {isMonthComplete
              ? "Mês completo"
              : `Salvar semana ${activeWeek}/${calendarFridays}`}
          </button>

          <button
            onClick={closeMonthAndAdvance}
            disabled={!nextMonth}
            className="flex h-10 w-full items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 text-xs font-bold text-zinc-300 transition hover:bg-zinc-900 hover:text-white focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {nextMonth ? `Avançar para ${formatMonthLabel(nextMonth)}` : "Concluir período"}
          </button>
        </div>
      </section>
    </div>
  );
}
