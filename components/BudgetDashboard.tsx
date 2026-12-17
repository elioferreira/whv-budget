"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  computeWeeklyBase, formatMonthLabel, MONTHS, paydaysInMonth,
} from "@/lib/calc";
import type { FixedData, MonthEntry, MonthRow } from "@/types/budget";
import BottomToolbar from "@/components/BottomToolbar";
import QuickExpenseLogger, { type QuickCategoryKey } from "@/components/QuickExpenseLogger";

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

type ExpenseDraft = Record<"fuel" | "camping" | "food" | "internet" | "leisure" | "contingencies", number>;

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
  "w-full rounded-lg border border-zinc-700/80 bg-zinc-950/70 px-3 py-1.5 text-right text-sm font-medium tabular-nums text-zinc-100 shadow-inner transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";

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

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="min-w-[155px] max-w-[220px] rounded-xl border border-zinc-700/80 bg-zinc-900/95 p-3 text-xs shadow-2xl backdrop-blur-md">
      <p className="mb-2 border-b border-zinc-800 pb-1.5 font-bold text-zinc-200">
        {label}
      </p>
      <div className="space-y-1.5">
        {payload.map((item) => (
          <div
            key={String(item.name)}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-1.5 text-zinc-400">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.name}
            </span>
            <span
              className={`font-semibold tabular-nums ${
                item.name === "Sal. Líquido"
                  ? "text-blue-300"
                  : item.name === "Total Gastos"
                  ? "text-red-300"
                  : "text-emerald-300"
              }`}
            >
              {formatNzd(Number(item.value))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function computeRowsFrozen(
  fixed: FixedData,
  months: string[],
  entries: Record<string, MonthEntry>,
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

  const [view, setView] = useState<"dashboard" | "logger">("dashboard");
  const [pendingQuickCount, setPendingQuickCount] = useState(0);

  const [fixed, setFixed] = useState<FixedData>(DEFAULT_FIXED);
  const [entries, setEntries] = useState<Record<string, MonthEntry>>({});
  const [selectedMonth, setSelectedMonth] = useState<string>("2027-09");
  const [draft, setDraft] = useState<ExpenseDraft>(EMPTY_DRAFT);
  const [loading, setLoading] = useState(true);
  const [savingMsg, setSavingMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [deleteTargetMonth, setDeleteTargetMonth] = useState<string | null>(null);

  // Carrega contagem inicial de itens pendentes para o badge do toolbar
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

  // Carrega rascunho salvo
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

  // Carrega dados do Supabase + backup de snapshots do localStorage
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
    showMsg(`${count} ${count === 1 ? "gasto enviado" : "gastos enviados"} para Gastos Semanais de ${formatMonthLabel(selectedMonth)}!`);
  }

  function handleScrollTo(id: string) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const chartData = useMemo(
    () =>
      rows.map((r) => ({
        name: r.label,
        "Sal. Líquido": Number(r.net.toFixed(2)),
        "Total Gastos": Number(r.totalExpenses.toFixed(2)),
        Economias: Number(r.savings.toFixed(2)),
      })),
    [rows]
  );

  if (loading) return <p className="p-6 text-sm text-zinc-500">Carregando orçamento...</p>;

  const totalAccumulated = rows.at(-1)?.accumulated ?? 0;

  return (
    <div className="space-y-6 pb-28">
      {/* TOAST */}
      {savingMsg && (
        <div
          role="status"
          className={`fixed bottom-24 right-4 z-50 max-w-[calc(100vw-2rem)] rounded-xl border px-4 py-2.5 text-xs font-medium shadow-2xl backdrop-blur-md ${
            savingMsg.isError
              ? "border-red-500/40 bg-red-950/90 text-red-200"
              : "border-emerald-500/40 bg-emerald-950/90 text-emerald-200"
          }`}
        >
          {savingMsg.text}
        </div>
      )}

      {/* MODAIS (mantidos no dashboard) */}
      {showCloseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  Fechamento de mês
                </span>
                <h3 className="mt-2 text-lg font-bold text-zinc-100">
                  Encerrar {formatMonthLabel(selectedMonth)}?
                </h3>
              </div>
              <button
                onClick={() => setShowCloseModal(false)}
                className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                aria-label="Fechar"
              >
                ✕
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              Você já registrou <strong className="text-zinc-100">{currentEntry.weeks} semanas</strong> em{" "}
              {formatMonthLabel(selectedMonth)} (o calendário tem{" "}
              <strong className="text-zinc-100">{calendarFridays} sextas-feiras</strong>).
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setShowCloseModal(false)}
                className="flex h-10 items-center justify-center rounded-xl border border-teal-500/40 bg-teal-950/60 px-3 text-xs font-semibold text-teal-200 transition hover:bg-teal-900/60"
              >
                Continuar no mês
              </button>
              <button
                onClick={closeMonthAndAdvance}
                className="flex h-10 items-center justify-center rounded-xl border border-teal-500/40 bg-teal-950/60 px-3 text-xs font-semibold text-teal-200 shadow-sm transition hover:bg-teal-900/60"
              >
                {nextMonth ? `Ir para ${formatMonthLabel(nextMonth)}` : "Concluir"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTargetMonth && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-300">
                  Apagar mês
                </span>
                <h3 className="mt-2 text-lg font-bold text-zinc-100">
                  Zerar {formatMonthLabel(deleteTargetMonth)}?
                </h3>
              </div>
              <button
                onClick={() => setDeleteTargetMonth(null)}
                className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                aria-label="Fechar"
              >
                ✕
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              Tem certeza que deseja apagar todas as semanas e gastos registrados em{" "}
              <strong className="text-zinc-100">{formatMonthLabel(deleteTargetMonth)}</strong>?
              Essa ação não pode ser desfeita.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setDeleteTargetMonth(null)}
                className="flex h-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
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

      {/* CONTEÚDO: VIEW DASHBOARD OU VIEW ANOTADOR */}
      {view === "logger" ? (
        <QuickExpenseLogger
          userId={userId}
          monthLabel={formatMonthLabel(selectedMonth)}
          onApplyToDraft={handleApplyQuickToDraft}
          onPendingChange={setPendingQuickCount}
          onToast={showMsg}
        />
      ) : (
        <>
          <div
            ref={topRef}
            onKeyDown={handleTopKeyDown}
            className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12"
          >
            {/* GANHOS SEMANAIS */}
            <div className="flex flex-col justify-between rounded-2xl border border-blue-500/30 bg-gradient-to-b from-blue-950/50 to-zinc-900/90 p-5 shadow-sm lg:col-span-4">
              <div>
                <div className="mb-4 border-b border-blue-500/30 pb-2 text-center">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-blue-300">
                    Ganhos Semanais
                  </h2>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="grid grid-cols-[1fr_105px] items-center gap-3">
                    <span className="text-zinc-300">Salário por hora</span>
                    <NumberInput
                      value={fixed.hourly_rate}
                      onChange={(v) => saveFixedField("hourly_rate", v)}
                      className={inputClass}
                    />
                  </div>
                  <div className="grid grid-cols-[1fr_105px] items-center gap-3">
                    <span className="text-zinc-300">Horas por semana</span>
                    <NumberInput
                      value={fixed.hours_per_week}
                      onChange={(v) => saveFixedField("hours_per_week", v)}
                      allowDecimals={false}
                      className={inputClass}
                    />
                  </div>
                  <p className="text-[10px] leading-snug text-blue-300/80">
                    As horas por semana valem para a próxima semana registrada. Semanas já salvas mantêm o valor da época.
                  </p>
                  <div className="grid grid-cols-[1fr_105px] items-center gap-3 border-t border-blue-500/20 pt-3">
                    <span className="font-medium text-zinc-200">Salário bruto semanal</span>
                    <span className="text-right font-semibold tabular-nums text-zinc-100">
                      {formatNzd(weeklyBase.gross)}
                    </span>
                  </div>
                  <div className="grid grid-cols-[1fr_105px] items-center gap-3">
                    <span className="text-xs leading-tight text-zinc-300 sm:text-sm">
                      Holiday Pay{" "}
                      <span className="text-blue-300">
                        (+8% = {formatNzd(weeklyBase.holidayPay)})
                      </span>
                    </span>
                    <div className="relative">
                      <NumberInput
                        value={Number((fixed.holiday_pay_rate * 100).toFixed(2))}
                        onChange={(v) => saveFixedField("holiday_pay_rate", v / 100)}
                        className={`${inputClass} pr-6`}
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-zinc-400">
                        %
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-[1fr_105px] items-center gap-3">
                    <span className="text-xs leading-tight text-zinc-300 sm:text-sm">
                      Imposto{" "}
                      <span className="text-blue-300">
                        (-{(fixed.tax_rate * 100).toFixed(2)}% = {formatNzd(weeklyBase.tax)})
                      </span>
                    </span>
                    <div className="relative">
                      <NumberInput
                        value={Number((fixed.tax_rate * 100).toFixed(2))}
                        onChange={(v) => saveFixedField("tax_rate", v / 100)}
                        className={`${inputClass} pr-6`}
                      />
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-zinc-400">
                        %
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-lg bg-blue-500/10 px-3 py-2.5">
                <span className="text-xs font-bold uppercase tracking-wide text-blue-300">
                  Salário semanal líquido
                </span>
                <span className="text-sm font-bold tabular-nums text-blue-200">
                  {formatNzd(weeklyBase.net)}
                </span>
              </div>
            </div>

            {/* GASTOS SEMANAIS */}
            <div className="flex flex-col justify-between rounded-2xl border border-red-500/30 bg-gradient-to-b from-red-950/50 to-zinc-900/90 p-5 shadow-sm lg:col-span-4">
              <div>
                <div className="mb-4 border-b border-red-500/30 pb-2 text-center">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-red-300">
                    Gastos Semanais ({formatMonthLabel(selectedMonth)})
                  </h2>
                </div>
                <div className="space-y-3 text-sm">
                  {EXPENSE_FIELDS.map((f) => (
                    <div key={f.key} className="grid grid-cols-[1fr_105px] items-center gap-3">
                      <span className="text-zinc-300">{f.label}</span>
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
                  <span className="text-xs font-bold uppercase tracking-wide text-red-300">
                    Gastos semanais totais
                  </span>
                  <span className="text-sm font-bold tabular-nums text-red-200">
                    {formatNzd(weeklyExpenseSum)}
                  </span>
                </div>
              </div>
            </div>

            {/* SELECIONE O MÊS */}
            <div className="flex flex-col justify-between rounded-2xl border border-teal-500/30 bg-gradient-to-b from-teal-950/50 to-zinc-900/90 p-5 shadow-sm lg:col-span-4">
              <div className="space-y-3">
                <div className="mb-4 flex items-center justify-between gap-3 border-b border-teal-500/30 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-300">
                    Selecione o Mês
                  </span>
                  <select
                    className="w-[130px] rounded-lg border border-teal-500/40 bg-zinc-950/80 px-3 py-1.5 text-center text-sm font-semibold text-zinc-100 focus:border-teal-400 focus:outline-none"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                  >
                    {MONTHS.map((m) => (
                      <option key={m} value={m}>{formatMonthLabel(m)}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between rounded-lg bg-teal-500/10 px-3 py-2 text-xs">
                  <span className="text-teal-200/80">Semanas registradas</span>
                  <div className="flex items-center gap-1.5">
                    {Array.from({ length: calendarFridays }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-2 w-2 rounded-full transition-all duration-300 ${
                          idx < currentEntry.weeks
                            ? "scale-110 bg-teal-300 shadow-[0_0_8px_rgba(45,212,191,0.7)]"
                            : "border border-teal-500/40 bg-zinc-950/60"
                        }`}
                      />
                    ))}
                    <span className="ml-1 font-semibold tabular-nums text-teal-100">
                      {currentEntry.weeks}/{calendarFridays}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-teal-500/20 bg-zinc-950/40 px-3 py-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Líquido no mês</span>
                    <span className="font-bold tabular-nums text-blue-400">
                      {formatNzd(selectedRow?.net ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Gastos no mês</span>
                    <span className="font-bold tabular-nums text-red-400">
                      {formatNzd(selectedRow?.totalExpenses ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Economia no mês</span>
                    <span className="font-bold tabular-nums text-emerald-400">
                      {formatNzd(selectedRow?.savings ?? 0)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                <p className="text-center text-[11px] leading-snug text-teal-200/70">
                  Preencha os gastos da semana e toque em{" "}
                  <strong className="font-semibold text-teal-200">Registrar</strong> para somar ao mês.
                  Use <strong className="font-semibold text-teal-200">Avançar</strong> para trocar de mês.
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={registerWeek}
                    className="flex h-10 items-center justify-center rounded-xl border border-teal-400/60 bg-teal-500/20 px-3 text-xs font-semibold text-teal-50 shadow-sm transition hover:bg-teal-500/30"
                  >
                    Registrar Semana ({currentEntry.weeks + 1})
                  </button>
                  <button
                    onClick={closeMonthAndAdvance}
                    disabled={!nextMonth}
                    className="flex h-10 items-center justify-center rounded-xl border border-zinc-700/80 bg-zinc-900/60 px-3 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Avançar →
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ECONOMIA TOTAL */}
          <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-950/50 to-zinc-900/90 p-5 shadow-sm">
            <div className="mb-4 border-b border-emerald-500/30 pb-2 text-center sm:text-left">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Economia Total
              </h2>
            </div>

            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-3">
              <div className="flex items-center justify-between rounded-xl border border-emerald-500/20 bg-zinc-950/40 px-4 py-3 text-sm">
                <span className="text-zinc-300">Economia em Dólar Neozelandês</span>
                <strong className="text-base font-bold tabular-nums text-emerald-200">
                  {formatNzd(totalAccumulated)}
                </strong>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-zinc-950/40 px-4 py-3 text-sm">
                <span className="text-zinc-300">Cotação NZD → BRL</span>
                <div className="w-[86px]">
                  <NumberInput
                    value={fixed.exchange_rate}
                    onChange={(v) => saveFixedField("exchange_rate", v)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 px-4 py-3">
                <span className="text-xs font-bold uppercase tracking-wide text-emerald-300">
                  Economia em Reais
                </span>
                <span className="text-base font-bold tabular-nums text-emerald-200">
                  {brl.format(totalAccumulated * fixed.exchange_rate)}
                </span>
              </div>
            </div>
          </section>

          {/* GRÁFICO */}
          <section id="grafico-whv" className="scroll-mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 shadow-sm">
            <h2 className="mb-4 text-lg font-bold text-zinc-100">FINANCEIRO WHV</h2>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "#a1a1aa" }}
                    interval="preserveStartEnd"
                  />
                  <YAxis tickFormatter={(v) => `$${Number(v).toFixed(0)}`} />
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{ fill: "rgba(255, 255, 255, 0.05)" }}
                    wrapperStyle={{ outline: "none", zIndex: 50 }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                  <Bar dataKey="Sal. Líquido" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Total Gastos" fill="#dc2626" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Economias" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* TABELA */}
          <section id="tabela-mensal" className="scroll-mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4 shadow-sm">
            <h2 className="mb-3 text-base font-semibold text-zinc-100">Resumo Mensal (SET/27 → SET/28)</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] xl:text-xs">
                <thead>
                  <tr className="border-b border-zinc-700 bg-zinc-800/80 text-[10px] uppercase text-zinc-300">
                    <th className="px-1.5 py-2">Mês</th>
                    <th className="px-1.5 py-2">Sem.</th>
                    <th className="px-1.5 py-2">Bruto</th>
                    <th className="px-1.5 py-2">Hol. Pay</th>
                    <th className="px-1.5 py-2">Impostos</th>
                    <th className="px-1.5 py-2">Líquido</th>
                    <th className="px-1.5 py-2">Comb.</th>
                    <th className="px-1.5 py-2">Camp.</th>
                    <th className="px-1.5 py-2">Alim.</th>
                    <th className="px-1.5 py-2">Internet</th>
                    <th className="px-1.5 py-2">Lazer</th>
                    <th className="px-1.5 py-2">Imprev.</th>
                    <th className="px-1.5 py-2">Total Gastos</th>
                    <th className="px-1.5 py-2">Economias</th>
                    <th className="px-1.5 py-2">Acum.</th>
                    <th className="px-1.5 py-2 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const isSelected = selectedMonth === r.month;
                    return (
                      <tr
                        key={r.month}
                        onClick={() => setSelectedMonth(r.month)}
                        className={`cursor-pointer border-b border-zinc-800 transition hover:bg-zinc-800/50 ${
                          isSelected ? "bg-teal-950/50" : ""
                        }`}
                      >
                        <td className="px-1.5 py-2 font-semibold text-zinc-100">{r.label}</td>
                        <td className="px-1.5 py-2 font-medium text-zinc-100">{r.weeks}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.gross)}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.holidayPay)}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.tax)}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap font-medium text-zinc-100">{formatNzd(r.net)}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.fuel)}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.camping)}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.food)}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.internet)}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.leisure)}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.contingencies)}</td>
                        <td className="px-1.5 py-2 whitespace-nowrap font-medium text-red-400">
                          {formatNzd(r.totalExpenses)}
                        </td>
                        <td
                          className={`px-1.5 py-2 whitespace-nowrap font-bold ${
                            r.savings < 0 ? "text-red-400" : "text-emerald-400"
                          }`}
                        >
                          {formatNzd(r.savings)}
                        </td>
                        <td className="px-1.5 py-2 whitespace-nowrap text-zinc-400">
                          {formatNzd(r.accumulated)}
                        </td>
                        <td className="px-1.5 py-2 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTargetMonth(r.month);
                            }}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700/70 bg-zinc-900/60 text-zinc-500 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
                            title={`Apagar ${r.label}`}
                            aria-label={`Apagar ${r.label}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* TOOLBAR INFERIOR */}
      <BottomToolbar
        activeView={view}
        onSelectDashboard={() => setView("dashboard")}
        onSelectLogger={() => setView("logger")}
        onScrollTo={handleScrollTo}
        pendingCount={pendingQuickCount}
        isAdmin={isAdmin}
      />
    </div>
  );
}