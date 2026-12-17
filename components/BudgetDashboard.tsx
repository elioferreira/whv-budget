"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  computeWeeklyBase, formatMonthLabel, MONTHS, paydaysInMonth,
} from "@/lib/calc";
import type { FixedData, MonthEntry, MonthRow } from "@/types/budget";
import BottomToolbar, { type AppView } from "@/components/BottomToolbar";
import QuickExpenseLogger, { type QuickCategoryKey } from "@/components/QuickExpenseLogger";
import ChartsAndSummary from "@/components/ChartsAndSummary";
import WalletManager from "@/components/WalletManager";

const DEFAULT_FIXED: FixedData = {
  hourly_rate: 23.95,
  hours_per_week: 40,
  holiday_pay_rate: 0.08,
  tax_rate: 0.3175,
  exchange_rate: 3.9,
  payday_weekday: 5,
};

const EXPENSE_FIELDS: {
  key: "fuel" | "camping" | "food" | "internet" | "leisure" | "contingencies";
  label: string;
}[] = [
  { key: "fuel", label: "Combustível" },
  { key: "camping", label: "Campings / Estacionamento" },
  { key: "food", label: "Alimentação" },
  { key: "internet", label: "Internet" },
  { key: "leisure", label: "Lazer / Passeios" },
  { key: "contingencies", label: "Imprevistos" },
];

type ExpenseDraft = Record<
  "fuel" | "camping" | "food" | "internet" | "leisure" | "contingencies",
  number
>;

const EMPTY_DRAFT: ExpenseDraft = {
  fuel: 0,
  camping: 0,
  food: 0,
  internet: 0,
  leisure: 0,
  contingencies: 0,
};

type Snapshot = {
  acc_gross: number;
  acc_holiday_pay: number;
  acc_tax: number;
  acc_net: number;
};

const numberBR = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatNzd = (value: number) => `$${numberBR.format(Number(value) || 0)}`;
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-right text-sm font-medium tabular-nums text-zinc-900 shadow-inner transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-700/80 dark:bg-zinc-950/70 dark:text-zinc-100";

function parseNumber(str: string): number {
  const cleaned = str.replace(",", ".").replace(/[^0-9.-]/g, "");
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

function formatDisplay(num: number): string {
  return String(num).replace(".", ",");
}

function NumberInput({
  value,
  onChange,
  className = "",
  allowDecimals = true,
  placeholder = "0",
}: {
  value: number;
  onChange: (val: number) => void;
  className?: string;
  allowDecimals?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = useState(() => formatDisplay(value));

  useEffect(() => {
    const parsed = parseNumber(text);
    if (parsed !== value) {
      setText(formatDisplay(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      type="text"
      inputMode={allowDecimals ? "decimal" : "numeric"}
      placeholder={placeholder}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        let val = e.target.value;
        if (!allowDecimals) {
          val = val.replace(/[^0-9]/g, "");
        } else {
          val = val.replace(/[^0-9.,-]/g, "");
        }
        setText(val);
        onChange(parseNumber(val));
      }}
      onBlur={() => {
        const num = parseNumber(text);
        setText(formatDisplay(num));
        onChange(num);
      }}
      className={className}
    />
  );
}

function computeRowsFrozen(
  fixed: FixedData,
  months: string[],
  entries: Record<string, MonthEntry>
): MonthRow[] {
  const base = computeWeeklyBase(fixed);
  let accumulated = 0;
  const rows: MonthRow[] = [];

  for (const month of months) {
    const e = entries[month];
    const weeks = e?.weeks !== undefined && e?.weeks !== null ? Number(e.weeks) : 0;

    const hasAcc =
      e?.acc_net !== undefined &&
      e?.acc_net !== null &&
      !Number.isNaN(Number(e.acc_net));

    const gross = hasAcc ? Number(e?.acc_gross ?? 0) : base.gross * weeks;
    const holidayPay = hasAcc ? Number(e?.acc_holiday_pay ?? 0) : base.holidayPay * weeks;
    const tax = hasAcc ? Number(e?.acc_tax ?? 0) : base.tax * weeks;
    const net = hasAcc ? Number(e?.acc_net ?? 0) : base.net * weeks;

    const fuel = Number(e?.fuel ?? 0);
    const camping = Number(e?.camping ?? 0);
    const food = Number(e?.food ?? 0);
    const internet = Number(e?.internet ?? 0);
    const leisure = Number(e?.leisure ?? 0);
    const contingencies = Number(e?.contingencies ?? 0);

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

export default function BudgetDashboard({
  userId,
  isAdmin = false,
}: {
  userId: string;
  isAdmin?: boolean;
}) {
  const supabase = createClient();
  const topRef = useRef<HTMLDivElement>(null);

  const [view, setView] = useState<AppView>("dashboard");
  const [pendingQuickCount, setPendingQuickCount] = useState(0);

  const [fixed, setFixed] = useState<FixedData>(DEFAULT_FIXED);
  const [entries, setEntries] = useState<Record<string, MonthEntry>>({});
  const [selectedMonth, setSelectedMonth] = useState<string>("2027-09");
  const [draft, setDraft] = useState<ExpenseDraft>(EMPTY_DRAFT);
  const [loading, setLoading] = useState(true);
  const [savingMsg, setSavingMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [deleteTargetMonth, setDeleteTargetMonth] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`whv:quick:${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setPendingQuickCount(parsed.length);
      }
    } catch {
      // ignora
    }
  }, [userId]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`whv:draft:${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        setDraft({
          fuel: Number(parsed.fuel ?? 0),
          camping: Number(parsed.camping ?? 0),
          food: Number(parsed.food ?? 0),
          internet: Number(parsed.internet ?? 0),
          leisure: Number(parsed.leisure ?? 0),
          contingencies: Number(parsed.contingencies ?? 0),
        });
      }
    } catch {
      // ignora
    }
  }, [userId]);

  useEffect(() => {
    try {
      localStorage.setItem(`whv:draft:${userId}`, JSON.stringify(draft));
    } catch {
      // ignora
    }
  }, [draft, userId]);

  useEffect(() => {
    async function load() {
      const [{ data: fixedRow }, { data: entriesRows }] = await Promise.all([
        supabase.from("fixed_data").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("monthly_entries").select("*").eq("user_id", userId),
      ]);

      let loadedFixed: FixedData = DEFAULT_FIXED;

      if (fixedRow) {
        loadedFixed = {
          hourly_rate: Number(fixedRow.hourly_rate ?? 23.95),
          hours_per_week: Number(fixedRow.hours_per_week ?? 40),
          holiday_pay_rate: Number(fixedRow.holiday_pay_rate ?? 0.08),
          tax_rate: Number(fixedRow.tax_rate ?? 0.3175),
          exchange_rate: Number(fixedRow.exchange_rate ?? 3.9),
          payday_weekday: Number(fixedRow.payday_weekday ?? 5),
        };
        setFixed(loadedFixed);
      } else {
        const grossW = DEFAULT_FIXED.hourly_rate * DEFAULT_FIXED.hours_per_week;
        await supabase.from("fixed_data").insert({
          user_id: userId,
          gross_weekly: grossW,
          tax_weekly: grossW * DEFAULT_FIXED.tax_rate,
          fixed_expenses_weekly: 0,
          ...DEFAULT_FIXED,
        });
      }

      let localSnaps: Record<string, Snapshot> = {};
      try {
        const rawSnaps = localStorage.getItem(`whv:snaps:${userId}`);
        if (rawSnaps) localSnaps = JSON.parse(rawSnaps);
      } catch {
        localSnaps = {};
      }

      const base = computeWeeklyBase(loadedFixed);
      const map: Record<string, MonthEntry> = {};
      const toPersist: Array<{ month: string; entry: MonthEntry }> = [];
      const nextSnaps: Record<string, Snapshot> = { ...localSnaps };

      (entriesRows ?? []).forEach((r) => {
        const weeks = Number(r.weeks ?? 0);

        const dbHasAcc =
          r.acc_net !== null &&
          r.acc_net !== undefined &&
          !Number.isNaN(Number(r.acc_net));

        const snap = localSnaps[r.month];

        let accGross: number | undefined;
        let accHoliday: number | undefined;
        let accTax: number | undefined;
        let accNet: number | undefined;

        if (dbHasAcc) {
          accGross = Number(r.acc_gross ?? 0);
          accHoliday = Number(r.acc_holiday_pay ?? 0);
          accTax = Number(r.acc_tax ?? 0);
          accNet = Number(r.acc_net ?? 0);
          nextSnaps[r.month] = {
            acc_gross: accGross,
            acc_holiday_pay: accHoliday,
            acc_tax: accTax,
            acc_net: accNet,
          };
        } else if (snap) {
          accGross = snap.acc_gross;
          accHoliday = snap.acc_holiday_pay;
          accTax = snap.acc_tax;
          accNet = snap.acc_net;
          toPersist.push({
            month: r.month,
            entry: {
              month: r.month,
              weeks,
              acc_gross: accGross,
              acc_holiday_pay: accHoliday,
              acc_tax: accTax,
              acc_net: accNet,
              fuel: Number(r.fuel ?? 0),
              camping: Number(r.camping ?? 0),
              food: Number(r.food ?? 0),
              internet: Number(r.internet ?? 0),
              leisure: Number(r.leisure ?? 0),
              contingencies: Number(r.contingencies ?? 0),
            },
          });
        } else if (weeks > 0) {
          accGross = base.gross * weeks;
          accHoliday = base.holidayPay * weeks;
          accTax = base.tax * weeks;
          accNet = base.net * weeks;
          nextSnaps[r.month] = {
            acc_gross: accGross,
            acc_holiday_pay: accHoliday,
            acc_tax: accTax,
            acc_net: accNet,
          };
          toPersist.push({
            month: r.month,
            entry: {
              month: r.month,
              weeks,
              acc_gross: accGross,
              acc_holiday_pay: accHoliday,
              acc_tax: accTax,
              acc_net: accNet,
              fuel: Number(r.fuel ?? 0),
              camping: Number(r.camping ?? 0),
              food: Number(r.food ?? 0),
              internet: Number(r.internet ?? 0),
              leisure: Number(r.leisure ?? 0),
              contingencies: Number(r.contingencies ?? 0),
            },
          });
        }

        map[r.month] = {
          month: r.month,
          weeks,
          acc_gross: accGross,
          acc_holiday_pay: accHoliday,
          acc_tax: accTax,
          acc_net: accNet,
          fuel: Number(r.fuel ?? 0),
          camping: Number(r.camping ?? 0),
          food: Number(r.food ?? 0),
          internet: Number(r.internet ?? 0),
          leisure: Number(r.leisure ?? 0),
          contingencies: Number(r.contingencies ?? 0),
        };
      });

      try {
        localStorage.setItem(`whv:snaps:${userId}`, JSON.stringify(nextSnaps));
      } catch {
        // ignora
      }

      setEntries(map);
      setLoading(false);

      for (const item of toPersist) {
        const e = item.entry;
        const payloadFull = {
          month: e.month,
          weeks: e.weeks,
          acc_gross: e.acc_gross ?? null,
          acc_holiday_pay: e.acc_holiday_pay ?? null,
          acc_tax: e.acc_tax ?? null,
          acc_net: e.acc_net ?? null,
          fuel: e.fuel,
          camping: e.camping,
          food: e.food,
          internet: e.internet,
          leisure: e.leisure,
          contingencies: e.contingencies,
          user_id: userId,
        };

        const { error } = await supabase
          .from("monthly_entries")
          .upsert(payloadFull, { onConflict: "user_id,month" });

        if (error) {
          await supabase.from("monthly_entries").upsert(
            {
              month: e.month,
              weeks: e.weeks,
              fuel: e.fuel,
              camping: e.camping,
              food: e.food,
              internet: e.internet,
              leisure: e.leisure,
              contingencies: e.contingencies,
              user_id: userId,
            },
            { onConflict: "user_id,month" }
          );
        }
      }
    }
    load();
  }, [userId]);

  const rows = useMemo(() => computeRowsFrozen(fixed, MONTHS, entries), [fixed, entries]);
  const weeklyBase = useMemo(() => computeWeeklyBase(fixed), [fixed]);

  const currentEntry: MonthEntry = entries[selectedMonth] ?? {
    month: selectedMonth,
    weeks: 0,
    fuel: 0,
    camping: 0,
    food: 0,
    internet: 0,
    leisure: 0,
    contingencies: 0,
  };

  const selectedRow = rows.find((r) => r.month === selectedMonth);
  const selectedIdx = MONTHS.indexOf(selectedMonth);
  const nextMonth =
    selectedIdx >= 0 && selectedIdx < MONTHS.length - 1 ? MONTHS[selectedIdx + 1] : null;

  const [ySel, mSel] = selectedMonth.split("-").map(Number);
  const calendarFridays = paydaysInMonth(ySel, mSel - 1, Number(fixed.payday_weekday));

  const weeklyExpenseSum = EXPENSE_FIELDS.reduce(
    (sum, f) => sum + Number(draft[f.key] || 0),
    0
  );

  function showMsg(text: string, isError = false) {
    setSavingMsg({ text, isError });
    setTimeout(() => setSavingMsg(null), 3500);
  }

  function saveSnapshotLocal(month: string, entry: MonthEntry) {
    try {
      const raw = localStorage.getItem(`whv:snaps:${userId}`);
      const snaps: Record<string, Snapshot> = raw ? JSON.parse(raw) : {};
      if (
        entry.acc_net !== undefined &&
        entry.acc_gross !== undefined &&
        entry.acc_holiday_pay !== undefined &&
        entry.acc_tax !== undefined
      ) {
        snaps[month] = {
          acc_gross: entry.acc_gross,
          acc_holiday_pay: entry.acc_holiday_pay,
          acc_tax: entry.acc_tax,
          acc_net: entry.acc_net,
        };
        localStorage.setItem(`whv:snaps:${userId}`, JSON.stringify(snaps));
      } else {
        delete snaps[month];
        localStorage.setItem(`whv:snaps:${userId}`, JSON.stringify(snaps));
      }
    } catch {
      // ignora
    }
  }

  function handleTopKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Enter") return;
    const target = e.target as HTMLElement;
    if (target.tagName !== "INPUT") return;
    e.preventDefault();
    const focusables = Array.from(
      topRef.current?.querySelectorAll<HTMLElement>("input, select") ?? []
    );
    const idx = focusables.indexOf(target);
    const next = focusables[idx + 1];
    if (next) {
      next.focus();
      if (next instanceof HTMLInputElement) next.select();
    }
  }

  async function saveFixedField(field: keyof FixedData, value: number) {
    const next = { ...fixed, [field]: value };
    setFixed(next);
    const grossW = next.hourly_rate * next.hours_per_week;
    const { error } = await supabase.from("fixed_data").upsert(
      {
        user_id: userId,
        gross_weekly: grossW,
        tax_weekly: grossW * next.tax_rate,
        fixed_expenses_weekly: 0,
        ...next,
      },
      { onConflict: "user_id" }
    );
    if (error) showMsg(`Erro ao salvar: ${error.message}`, true);
  }

  function updateDraft(field: keyof ExpenseDraft, value: number) {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  async function persistEntry(entry: MonthEntry, msg: string) {
    const payloadFull = {
      month: entry.month,
      weeks: entry.weeks,
      acc_gross: entry.acc_gross ?? null,
      acc_holiday_pay: entry.acc_holiday_pay ?? null,
      acc_tax: entry.acc_tax ?? null,
      acc_net: entry.acc_net ?? null,
      fuel: entry.fuel,
      camping: entry.camping,
      food: entry.food,
      internet: entry.internet,
      leisure: entry.leisure,
      contingencies: entry.contingencies,
      user_id: userId,
    };

    const { error } = await supabase
      .from("monthly_entries")
      .upsert(payloadFull, { onConflict: "user_id,month" });

    if (error) {
      const { error: fallbackError } = await supabase.from("monthly_entries").upsert(
        {
          month: entry.month,
          weeks: entry.weeks,
          fuel: entry.fuel,
          camping: entry.camping,
          food: entry.food,
          internet: entry.internet,
          leisure: entry.leisure,
          contingencies: entry.contingencies,
          user_id: userId,
        },
        { onConflict: "user_id,month" }
      );

      if (fallbackError) {
        showMsg(`Erro ao salvar: ${fallbackError.message}`, true);
      } else {
        showMsg(msg, false);
      }
    } else {
      showMsg(msg, false);
    }
  }

  async function registerWeek() {
    const nextWeeks = Number(currentEntry.weeks || 0) + 1;

    const baseGross =
      currentEntry.acc_gross !== undefined
        ? currentEntry.acc_gross
        : weeklyBase.gross * currentEntry.weeks;
    const baseHoliday =
      currentEntry.acc_holiday_pay !== undefined
        ? currentEntry.acc_holiday_pay
        : weeklyBase.holidayPay * currentEntry.weeks;
    const baseTax =
      currentEntry.acc_tax !== undefined
        ? currentEntry.acc_tax
        : weeklyBase.tax * currentEntry.weeks;
    const baseNet =
      currentEntry.acc_net !== undefined
        ? currentEntry.acc_net
        : weeklyBase.net * currentEntry.weeks;

    const updated: MonthEntry = {
      ...currentEntry,
      weeks: nextWeeks,
      acc_gross: baseGross + weeklyBase.gross,
      acc_holiday_pay: baseHoliday + weeklyBase.holidayPay,
      acc_tax: baseTax + weeklyBase.tax,
      acc_net: baseNet + weeklyBase.net,
      fuel: Number(currentEntry.fuel || 0) + Number(draft.fuel || 0),
      camping: Number(currentEntry.camping || 0) + Number(draft.camping || 0),
      food: Number(currentEntry.food || 0) + Number(draft.food || 0),
      internet: Number(currentEntry.internet || 0) + Number(draft.internet || 0),
      leisure: Number(currentEntry.leisure || 0) + Number(draft.leisure || 0),
      contingencies: Number(currentEntry.contingencies || 0) + Number(draft.contingencies || 0),
    };

    setEntries((prev) => ({ ...prev, [selectedMonth]: updated }));
    saveSnapshotLocal(selectedMonth, updated);

    await persistEntry(
      updated,
      `${formatMonthLabel(selectedMonth)}: semana ${nextWeeks} registrada`
    );

    if (nextWeeks >= 4) {
      setShowCloseModal(true);
    }
  }

  async function closeMonthAndAdvance() {
    setShowCloseModal(false);
    await persistEntry(currentEntry, `${formatMonthLabel(selectedMonth)} encerrado`);
    if (nextMonth) {
      setSelectedMonth(nextMonth);
    } else {
      showMsg("Último mês do período concluído");
    }
  }

  async function confirmResetMonth(month: string) {
    const updated: MonthEntry = {
      month,
      weeks: 0,
      acc_gross: undefined,
      acc_holiday_pay: undefined,
      acc_tax: undefined,
      acc_net: undefined,
      fuel: 0,
      camping: 0,
      food: 0,
      internet: 0,
      leisure: 0,
      contingencies: 0,
    };
    setEntries((prev) => ({ ...prev, [month]: updated }));
    saveSnapshotLocal(month, updated);

    const { error } = await supabase.from("monthly_entries").upsert(
      {
        ...updated,
        acc_gross: null,
        acc_holiday_pay: null,
        acc_tax: null,
        acc_net: null,
        user_id: userId,
      },
      { onConflict: "user_id,month" }
    );

    if (error) {
      await supabase.from("monthly_entries").upsert(
        {
          month,
          weeks: 0,
          fuel: 0,
          camping: 0,
          food: 0,
          internet: 0,
          leisure: 0,
          contingencies: 0,
          user_id: userId,
        },
        { onConflict: "user_id,month" }
      );
    }

    setDeleteTargetMonth(null);
    if (error) {
      showMsg(`${formatMonthLabel(month)} zerado (localmente)`);
    } else {
      showMsg(`${formatMonthLabel(month)} zerado com sucesso`);
    }
  }

  function handleApplyQuickToDraft(
    totals: Record<QuickCategoryKey, number>,
    count: number
  ) {
    setDraft((prev) => ({
      fuel: Number(prev.fuel || 0) + Number(totals.fuel || 0),
      camping: Number(prev.camping || 0) + Number(totals.camping || 0),
      food: Number(prev.food || 0) + Number(totals.food || 0),
      internet: Number(prev.internet || 0) + Number(totals.internet || 0),
      leisure: Number(prev.leisure || 0) + Number(totals.leisure || 0),
      contingencies: Number(prev.contingencies || 0) + Number(totals.contingencies || 0),
    }));
    setView("dashboard");
    window.scrollTo({ top: 0, behavior: "smooth" });
    showMsg(
      `${count} ${count === 1 ? "gasto enviado" : "gastos enviados"} para Gastos Semanais de ${formatMonthLabel(selectedMonth)}!`
    );
  }

  if (loading) return <p className="p-6 text-sm text-zinc-500 dark:text-zinc-500">Carregando orçamento...</p>;

  const totalAccumulated = rows.at(-1)?.accumulated ?? 0;

  return (
    <div className="space-y-6 pb-28">
      {savingMsg && (
        <div
          role="status"
          className={`fixed bottom-24 right-4 z-50 max-w-[calc(100vw-2rem)] rounded-xl border px-4 py-2.5 text-xs font-medium shadow-2xl backdrop-blur-md ${
            savingMsg.isError
              ? "border-red-500/40 bg-red-100 text-red-700 dark:bg-red-950/90 dark:text-red-200"
              : "border-emerald-500/40 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/90 dark:text-emerald-200"
          }`}
        >
          {savingMsg.text}
        </div>
      )}

      {showCloseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm dark:bg-black/70">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Fechamento de mês
                </span>
                <h3 className="mt-2 text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  Encerrar {formatMonthLabel(selectedMonth)}?
                </h3>
              </div>
              <button
                onClick={() => setShowCloseModal(false)}
                className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                aria-label="Fechar"
              >
                ✕
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
              Você já registrou <strong className="text-zinc-900 dark:text-zinc-100">{currentEntry.weeks} semanas</strong> em{" "}
              {formatMonthLabel(selectedMonth)} (o calendário tem{" "}
              <strong className="text-zinc-900 dark:text-zinc-100">{calendarFridays} sextas-feiras</strong>).
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setShowCloseModal(false)}
                className="flex h-10 items-center justify-center rounded-xl border border-teal-500/40 bg-teal-50 px-3 text-xs font-semibold text-teal-700 transition hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60"
              >
                Continuar no mês
              </button>
              <button
                onClick={closeMonthAndAdvance}
                className="flex h-10 items-center justify-center rounded-xl border border-teal-500/40 bg-teal-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-500 dark:border-teal-500/40 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60"
              >
                {nextMonth ? `Ir para ${formatMonthLabel(nextMonth)}` : "Concluir"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTargetMonth && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm dark:bg-black/70">
          <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-white p-6 shadow-2xl dark:bg-zinc-900">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-300">
                  Apagar mês
                </span>
                <h3 className="mt-2 text-lg font-bold text-zinc-900 dark:text-zinc-100">
                  Zerar {formatMonthLabel(deleteTargetMonth)}?
                </h3>
              </div>
              <button
                onClick={() => setDeleteTargetMonth(null)}
                className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                aria-label="Fechar"
              >
                ✕
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
              Tem certeza que deseja apagar todas as semanas e gastos registrados em{" "}
              <strong className="text-zinc-900 dark:text-zinc-100">{formatMonthLabel(deleteTargetMonth)}</strong>?
              Essa ação não pode ser desfeita.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setDeleteTargetMonth(null)}
                className="flex h-10 items-center justify-center rounded-xl border border-zinc-300 bg-zinc-100 px-3 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                Cancelar
              </button>
              <button
                onClick={() => confirmResetMonth(deleteTargetMonth)}
                className="flex h-10 items-center justify-center rounded-xl bg-red-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-red-500"
              >
                Sim, apagar mês
              </button>
            </div>
          </div>
        </div>
      )}

      {view === "logger" && (
        <QuickExpenseLogger
          userId={userId}
          monthLabel={formatMonthLabel(selectedMonth)}
          onApplyToDraft={handleApplyQuickToDraft}
          onPendingChange={setPendingQuickCount}
          onToast={showMsg}
        />
      )}

      {view === "charts" && (
        <ChartsAndSummary
          rows={rows}
          selectedMonth={selectedMonth}
          onSelectMonth={setSelectedMonth}
          onRequestDeleteMonth={setDeleteTargetMonth}
          exchangeRate={fixed.exchange_rate}
        />
      )}

      {view === "wallet" && (
        <WalletManager
          userId={userId}
          exchangeRate={fixed.exchange_rate}
          totalBudgetSavings={totalAccumulated}
          onToast={showMsg}
        />
      )}

      {view === "dashboard" && (
        <>
          <div
            ref={topRef}
            onKeyDown={handleTopKeyDown}
            className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12"
          >
            {/* GANHOS SEMANAIS */}
            <div className="flex flex-col justify-between rounded-2xl border border-blue-500/30 bg-gradient-to-b from-blue-50 to-white p-5 shadow-sm dark:border-blue-500/30 dark:from-blue-950/50 dark:to-zinc-900/90 lg:col-span-4">
              <div>
                <div className="mb-4 border-b border-blue-500/30 pb-2 text-center">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                    Ganhos Semanais
                  </h2>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="grid grid-cols-[1fr_105px] items-center gap-3">
                    <span className="text-zinc-600 dark:text-zinc-300">Salário por hora</span>
                    <NumberInput
                      value={fixed.hourly_rate}
                      onChange={(v) => saveFixedField("hourly_rate", v)}
                      className={inputClass}
                    />
                  </div>
                  <div className="grid grid-cols-[1fr_105px] items-center gap-3">
                    <span className="text-zinc-600 dark:text-zinc-300">Horas por semana</span>
                    <NumberInput
                      value={fixed.hours_per_week}
                      onChange={(v) => saveFixedField("hours_per_week", v)}
                      allowDecimals={false}
                      className={inputClass}
                    />
                  </div>
                  <p className="text-[10px] leading-snug text-blue-700/80 dark:text-blue-300/80">
                    As horas por semana valem para a próxima semana registrada. Semanas já salvas mantêm o valor da época.
                  </p>
                  <div className="grid grid-cols-[1fr_105px] items-center gap-3 border-t border-blue-500/20 pt-3">
                    <span className="font-medium text-zinc-700 dark:text-zinc-200">Salário bruto semanal</span>
                    <span className="text-right font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {formatNzd(weeklyBase.gross)}
                    </span>
                  </div>
                  <div className="grid grid-cols-[1fr_105px] items-center gap-3">
                    <span className="text-xs leading-tight text-zinc-600 dark:text-zinc-300 sm:text-sm">
                      Holiday Pay{" "}
                      <span className="text-blue-700 dark:text-blue-300">
                        (+8% = {formatNzd(weeklyBase.holidayPay)})
                      </span>
                    </span>
                    <div className="relative">
                      <NumberInput
                        value={Number((fixed.holiday_pay_rate * 100).toFixed(2))}
                        onChange={(v) => saveFixedField("holiday_pay_rate", v / 100)}
                        className={`${inputClass} pr-6`}
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        %
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-[1fr_105px] items-center gap-3">
                    <span className="text-xs leading-tight text-zinc-600 dark:text-zinc-300 sm:text-sm">
                      Imposto{" "}
                      <span className="text-blue-700 dark:text-blue-300">
                        (-{(fixed.tax_rate * 100).toFixed(2)}% = {formatNzd(weeklyBase.tax)})
                      </span>
                    </span>
                    <div className="relative">
                      <NumberInput
                        value={Number((fixed.tax_rate * 100).toFixed(2))}
                        onChange={(v) => saveFixedField("tax_rate", v / 100)}
                        className={`${inputClass} pr-6`}
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        %
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-lg bg-blue-500/10 px-3 py-2.5">
                <span className="text-xs font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                  Salário semanal líquido
                </span>
                <span className="text-sm font-bold tabular-nums text-blue-800 dark:text-blue-200">
                  {formatNzd(weeklyBase.net)}
                </span>
              </div>
            </div>

            {/* GASTOS SEMANAIS */}
            <div className="flex flex-col justify-between rounded-2xl border border-red-500/30 bg-gradient-to-b from-red-50 to-white p-5 shadow-sm dark:border-red-500/30 dark:from-red-950/50 dark:to-zinc-900/90 lg:col-span-4">
              <div>
                <div className="mb-4 border-b border-red-500/30 pb-2 text-center">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-300">
                    Gastos Semanais ({formatMonthLabel(selectedMonth)})
                  </h2>
                </div>
                <div className="space-y-3 text-sm">
                  {EXPENSE_FIELDS.map((f) => (
                    <div key={f.key} className="grid grid-cols-[1fr_105px] items-center gap-3">
                      <span className="text-zinc-600 dark:text-zinc-300">{f.label}</span>
                      <NumberInput
                        value={Number(draft[f.key] || 0)}
                        onChange={(v) => updateDraft(f.key, v)}
                        className={inputClass}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between rounded-lg bg-red-500/10 px-3 py-2.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-300">
                    Gastos semanais totais
                  </span>
                  <span className="text-sm font-bold tabular-nums text-red-800 dark:text-red-200">
                    {formatNzd(weeklyExpenseSum)}
                  </span>
                </div>
              </div>
            </div>

            {/* SELECIONE O MÊS */}
            <div className="flex flex-col justify-between rounded-2xl border border-teal-500/30 bg-gradient-to-b from-teal-50 to-white p-5 shadow-sm dark:border-teal-500/30 dark:from-teal-950/50 dark:to-zinc-900/90 lg:col-span-4">
              <div className="space-y-3">
                <div className="mb-4 flex items-center justify-between gap-3 border-b border-teal-500/30 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    Selecione o Mês
                  </span>
                  <select
                    className="w-[130px] rounded-lg border border-teal-500/40 bg-white px-3 py-1.5 text-center text-sm font-semibold text-zinc-900 focus:border-teal-500 focus:outline-none dark:bg-zinc-950/80 dark:text-zinc-100"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                  >
                    {MONTHS.map((m) => (
                      <option key={m} value={m}>{formatMonthLabel(m)}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between rounded-lg bg-teal-500/10 px-3 py-2 text-xs">
                  <span className="text-teal-800/80 dark:text-teal-200/80">Semanas registradas</span>
                  <div className="flex items-center gap-1.5">
                    {Array.from({ length: calendarFridays }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-2 w-2 rounded-full transition-all duration-300 ${
                          idx < currentEntry.weeks
                            ? "scale-110 bg-teal-500 shadow-[0_0_8px_rgba(20,184,166,0.5)] dark:bg-teal-300"
                            : "border border-teal-500/40 bg-white dark:bg-zinc-950/60"
                        }`}
                      />
                    ))}
                    <span className="ml-1 font-semibold tabular-nums text-teal-900 dark:text-teal-100">
                      {currentEntry.weeks}/{calendarFridays}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-teal-500/20 bg-white/70 px-3 py-2 text-xs dark:bg-zinc-950/40">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Líquido no mês</span>
                    <span className="font-bold tabular-nums text-blue-600 dark:text-blue-400">
                      {formatNzd(selectedRow?.net ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Gastos no mês</span>
                    <span className="font-bold tabular-nums text-red-600 dark:text-red-400">
                      {formatNzd(selectedRow?.totalExpenses ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Economia no mês</span>
                    <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatNzd(selectedRow?.savings ?? 0)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                <p className="text-center text-[11px] leading-snug text-teal-800/70 dark:text-teal-200/70">
                  Preencha os gastos da semana e toque em{" "}
                  <strong className="font-semibold text-teal-800 dark:text-teal-200">Registrar</strong> para somar ao mês.
                  Use <strong className="font-semibold text-teal-800 dark:text-teal-200">Avançar</strong> para trocar de mês.
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={registerWeek}
                    className="flex h-10 items-center justify-center rounded-xl border border-teal-500/50 bg-teal-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-500 dark:border-teal-400/60 dark:bg-teal-500/20 dark:text-teal-50 dark:hover:bg-teal-500/30"
                  >
                    Registrar Semana ({currentEntry.weeks + 1})
                  </button>
                  <button
                    onClick={closeMonthAndAdvance}
                    disabled={!nextMonth}
                    className="flex h-10 items-center justify-center rounded-xl border border-zinc-300 bg-zinc-100 px-3 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700/80 dark:bg-zinc-900/60 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    Avançar →
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ECONOMIA TOTAL */}
          <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-50 to-white p-5 shadow-sm dark:border-emerald-500/30 dark:from-emerald-950/50 dark:to-zinc-900/90">
            <div className="mb-4 border-b border-emerald-500/30 pb-2 text-center sm:text-left">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Economia Total
              </h2>
            </div>

            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/20 bg-white/70 px-4 py-3 text-sm dark:bg-zinc-950/40">
                <span className="text-zinc-600 dark:text-zinc-300">Economia em Dólar Neozelandês</span>
                <strong className="text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-200">
                  {formatNzd(totalAccumulated)}
                </strong>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-white/70 px-4 py-3 text-sm dark:bg-zinc-950/40">
                <span className="text-zinc-600 dark:text-zinc-300">Cotação NZD → BRL</span>
                <div className="w-[86px]">
                  <NumberInput
                    value={fixed.exchange_rate}
                    onChange={(v) => saveFixedField("exchange_rate", v)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 px-4 py-3">
                <span className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                  Economia em Reais
                </span>
                <span className="text-base font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
                  {brl.format(totalAccumulated * fixed.exchange_rate)}
                </span>
              </div>
            </div>
          </section>
        </>
      )}

      <BottomToolbar
        activeView={view}
        onSelectView={setView}
        pendingCount={pendingQuickCount}
        isAdmin={isAdmin}
      />
    </div>
  );
}