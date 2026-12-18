"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Shield,
  LogOut,
  Sun,
  Moon,
  MoreHorizontal,
  Users,
  Check,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  computeWeeklyBase,
  formatMonthLabel,
  MONTHS,
  paydaysInMonth,
} from "@/lib/calc";
import type {
  FixedData,
  GroupMember,
  MonthEntry,
  MonthRow,
  QuickCategoryKey,
  QuickExpenseItem,
} from "@/types/budget";
import BottomToolbar, { type AppView } from "@/components/BottomToolbar";
import QuickExpenseLogger from "@/components/QuickExpenseLogger";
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
  { key: "contingencies", label: "Van / Imprevistos" },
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
const formatNzd = (v: number) => `$${numberBR.format(Number(v) || 0)}`;
const formatNzDollar = (v: number) => `NZ$ ${numberBR.format(Number(v) || 0)}`;
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-right text-sm font-medium tabular-nums text-zinc-900 shadow-inner transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-950/80 dark:text-zinc-100";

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
    if (parsed !== value) setText(formatDisplay(value));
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
        if (!allowDecimals) val = val.replace(/[^0-9]/g, "");
        else val = val.replace(/[^0-9.,-]/g, "");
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

function AnimatedTitle({ isHeader = false }: { isHeader?: boolean }) {
  const fullText = "WHV Finance";
  const [visibleCount, setVisibleCount] = useState(0);

  useEffect(() => {
    setVisibleCount(0);
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      setVisibleCount(i);
      if (i >= fullText.length) clearInterval(timer);
    }, 90);
    return () => clearInterval(timer);
  }, []);

  if (isHeader) {
    return (
      <span className="inline-block text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-2xl">
        {fullText.slice(0, visibleCount)}
        {visibleCount < fullText.length && (
          <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-emerald-500 align-middle" />
        )}
      </span>
    );
  }

  return (
    <span className="inline-block text-2xl font-black tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-4xl">
      {fullText.slice(0, visibleCount)}
      {visibleCount < fullText.length && (
        <span className="ml-0.5 inline-block h-6 w-1.5 animate-pulse bg-emerald-400 align-middle" />
      )}
    </span>
  );
}

function NzFlagCircle({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-label="Nova Zelândia" role="img">
      <defs>
        <clipPath id="nzCircleMain">
          <circle cx="30" cy="30" r="30" />
        </clipPath>
      </defs>
      <g clipPath="url(#nzCircleMain)">
        <rect width="60" height="60" fill="#00247d" />
        <g>
          <rect width="30" height="30" fill="#012169" />
          <path d="M0,0 L30,30 M30,0 L0,30" stroke="#fff" strokeWidth="6" />
          <path d="M0,0 L30,30 M30,0 L0,30" stroke="#c8102e" strokeWidth="2.5" />
          <path d="M15,0 V30 M0,15 H30" stroke="#fff" strokeWidth="10" />
          <path d="M15,0 V30 M0,15 H30" stroke="#c8102e" strokeWidth="6" />
        </g>
        <g fill="#c8102e" stroke="#fff" strokeWidth="1">
          <circle cx="45" cy="15" r="2.6" />
          <circle cx="50" cy="30" r="2.2" />
          <circle cx="44" cy="43" r="2.6" />
          <circle cx="36" cy="32" r="2.1" />
        </g>
      </g>
      <circle cx="30" cy="30" r="29" fill="none" stroke="rgba(128,128,128,0.25)" strokeWidth="2" />
    </svg>
  );
}

export default function BudgetDashboard({
  userId,
  isAdmin = false,
  displayName = "Usuário",
}: {
  userId: string;
  isAdmin?: boolean;
  displayName?: string;
}) {
  const supabase = createClient();
  const topRef = useRef<HTMLDivElement>(null);

  const [view, setView] = useState<AppView>("home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [pendingQuickCount, setPendingQuickCount] = useState(0);
  const [lastWeekTotals, setLastWeekTotals] = useState<Record<QuickCategoryKey, number>>({
    fuel: 0,
    camping: 0,
    food: 0,
    internet: 0,
    leisure: 0,
    contingencies: 0,
  });

  const [fixed, setFixed] = useState<FixedData>(DEFAULT_FIXED);
  const [entries, setEntries] = useState<Record<string, MonthEntry>>({});
  const [selectedMonth, setSelectedMonth] = useState<string>("2027-09");
  const [draft, setDraft] = useState<ExpenseDraft>(EMPTY_DRAFT);
  const [loading, setLoading] = useState(true);
  const [savingMsg, setSavingMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [deleteTargetMonth, setDeleteTargetMonth] = useState<string | null>(null);

  const [members, setMembers] = useState<GroupMember[]>([]);
  const [quickExpenses, setQuickExpenses] = useState<QuickExpenseItem[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem("whv:theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("whv:theme", next);
    } catch {}
    const root = document.documentElement;
    if (next === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.remove("dark");
      root.classList.add("light");
    }
    setMenuOpen(false);
  }

  async function refreshQuickExpenses() {
    try {
      const { data } = await supabase.from("quick_expenses").select("*");
      if (data) {
        setQuickExpenses(
          data.map((r) => ({
            id: String(r.id),
            user_id: String(r.user_id),
            category: r.category,
            description: String(r.description ?? ""),
            amount: Number(r.amount ?? 0),
            paid_by: String(r.paid_by ?? r.user_id),
            split_with: Array.isArray(r.split_with) ? r.split_with.map(String) : [],
            expense_date: String(r.expense_date ?? ""),
            settled: Boolean(r.settled),
            created_at: String(r.created_at ?? ""),
          }))
        );
      }
    } catch {}
  }

  useEffect(() => {
    async function loadMembersAndExpenses() {
      try {
        const [{ data: profs }, { data: qExp }] = await Promise.all([
          supabase.from("profiles").select("id, email, revtag"),
          supabase.from("quick_expenses").select("*").order("created_at", { ascending: false }),
        ]);

        if (profs) {
          setMembers(
            profs.map((p) => ({
              id: String(p.id),
              name: (p.email as string)?.split("@")[0] || "Amigo",
              email: String(p.email ?? ""),
              revtag: p.revtag ? String(p.revtag) : null,
            }))
          );
        }

        if (qExp) {
          setQuickExpenses(
            qExp.map((r) => ({
              id: String(r.id),
              user_id: String(r.user_id),
              category: r.category,
              description: String(r.description ?? ""),
              amount: Number(r.amount ?? 0),
              paid_by: String(r.paid_by ?? r.user_id),
              split_with: Array.isArray(r.split_with) ? r.split_with.map(String) : [],
              expense_date: String(r.expense_date ?? ""),
              settled: Boolean(r.settled),
              created_at: String(r.created_at ?? ""),
            }))
          );
        }
      } catch {}
    }
    loadMembersAndExpenses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`whv:quick:${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setPendingQuickCount(parsed.length);
      }
      const rawLast = localStorage.getItem(`whv:lastWeekTotals:${userId}`);
      if (rawLast) {
        const parsedLast = JSON.parse(rawLast);
        setLastWeekTotals({
          fuel: Number(parsedLast.fuel ?? 0),
          camping: Number(parsedLast.camping ?? 0),
          food: Number(parsedLast.food ?? 0),
          internet: Number(parsedLast.internet ?? 0),
          leisure: Number(parsedLast.leisure ?? 0),
          contingencies: Number(parsedLast.contingencies ?? 0),
        });
      }
    } catch {}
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
    } catch {}
  }, [userId]);

  useEffect(() => {
    try {
      localStorage.setItem(`whv:draft:${userId}`, JSON.stringify(draft));
    } catch {}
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
      } catch {}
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const nextMonth = selectedIdx >= 0 && selectedIdx < MONTHS.length - 1 ? MONTHS[selectedIdx + 1] : null;

  const [ySel, mSel] = selectedMonth.split("-").map(Number);
  const calendarFridays = paydaysInMonth(ySel, mSel - 1, Number(fixed.payday_weekday));

  const weeklyExpenseSum = EXPENSE_FIELDS.reduce((sum, f) => sum + Number(draft[f.key] || 0), 0);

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
      } else {
        delete snaps[month];
      }
      localStorage.setItem(`whv:snaps:${userId}`, JSON.stringify(snaps));
    } catch {}
  }

  function handleTopKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Enter") return;
    const target = e.target as HTMLElement;
    if (target.tagName !== "INPUT") return;
    e.preventDefault();
    const focusables = Array.from(topRef.current?.querySelectorAll<HTMLElement>("input, select") ?? []);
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
      if (fallbackError) showMsg(`Erro ao salvar: ${fallbackError.message}`, true);
      else showMsg(msg, false);
    } else showMsg(msg, false);
  }

  async function registerWeek() {
    const nextWeeks = Number(currentEntry.weeks || 0) + 1;
    const baseGross =
      currentEntry.acc_gross !== undefined ? currentEntry.acc_gross : weeklyBase.gross * currentEntry.weeks;
    const baseHoliday =
      currentEntry.acc_holiday_pay !== undefined
        ? currentEntry.acc_holiday_pay
        : weeklyBase.holidayPay * currentEntry.weeks;
    const baseTax =
      currentEntry.acc_tax !== undefined ? currentEntry.acc_tax : weeklyBase.tax * currentEntry.weeks;
    const baseNet =
      currentEntry.acc_net !== undefined ? currentEntry.acc_net : weeklyBase.net * currentEntry.weeks;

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

    const savedTotals = {
      fuel: Number(draft.fuel || 0),
      camping: Number(draft.camping || 0),
      food: Number(draft.food || 0),
      internet: Number(draft.internet || 0),
      leisure: Number(draft.leisure || 0),
      contingencies: Number(draft.contingencies || 0),
    };
    setLastWeekTotals(savedTotals);
    try {
      localStorage.setItem(`whv:lastWeekTotals:${userId}`, JSON.stringify(savedTotals));
    } catch {}

    setDraft(EMPTY_DRAFT);
    try {
      localStorage.setItem(`whv:draft:${userId}`, JSON.stringify(EMPTY_DRAFT));
    } catch {}

    setEntries((prev) => ({ ...prev, [selectedMonth]: updated }));
    saveSnapshotLocal(selectedMonth, updated);
    await persistEntry(updated, `${formatMonthLabel(selectedMonth)}: semana ${nextWeeks} registrada`);
    if (nextWeeks >= 4) setShowCloseModal(true);
  }

  async function closeMonthAndAdvance() {
    setShowCloseModal(false);
    await persistEntry(currentEntry, `${formatMonthLabel(selectedMonth)} encerrado`);
    if (nextMonth) setSelectedMonth(nextMonth);
    else showMsg("Último mês do período concluído");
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
    showMsg(
      error
        ? `${formatMonthLabel(month)} zerado (localmente)`
        : `${formatMonthLabel(month)} zerado com sucesso`
    );
  }

  function handleApplyQuickToDraft(totals: Record<QuickCategoryKey, number>, count: number) {
    const newDraft: ExpenseDraft = {
      fuel: Number(totals.fuel || 0),
      camping: Number(totals.camping || 0),
      food: Number(totals.food || 0),
      internet: Number(totals.internet || 0),
      leisure: Number(totals.leisure || 0),
      contingencies: Number(totals.contingencies || 0),
    };
    setDraft(newDraft);
    try {
      localStorage.setItem(`whv:draft:${userId}`, JSON.stringify(newDraft));
    } catch {}
    setView("weeks");
    window.scrollTo({ top: 0, behavior: "smooth" });
    showMsg(
      `${count} ${count === 1 ? "gasto enviado" : "gastos enviados"} para Gastos Semanais de ${formatMonthLabel(selectedMonth)}!`
    );
  }

  const totalAccumulated = rows.at(-1)?.accumulated ?? 0;
  const monthLabelNow = formatMonthLabel(selectedMonth);
  const monthNet = selectedRow?.net ?? 0;
  const monthExpenses = selectedRow?.totalExpenses ?? 0;
  const monthSavings = selectedRow?.savings ?? 0;
  const monthWeeks = currentEntry.weeks ?? 0;

  const myGroupBalance = useMemo(() => {
    const bal: Record<string, number> = {};
    members.forEach((m) => (bal[m.id] = 0));
    quickExpenses.forEach((ex) => {
      if (!ex.split_with || ex.split_with.length === 0) return;
      const participants = Array.from(new Set([ex.paid_by, ...ex.split_with]));
      if (participants.length < 2) return;
      const share = Number(ex.amount) / participants.length;
      participants.forEach((pid) => {
        if (pid === ex.paid_by) bal[pid] = (bal[pid] ?? 0) + share * (participants.length - 1);
        else bal[pid] = (bal[pid] ?? 0) - share;
      });
    });
    return bal[userId] ?? 0;
  }, [members, quickExpenses, userId]);

  if (loading) {
    return <p className="p-6 text-sm text-zinc-500 dark:text-zinc-500">Carregando orçamento...</p>;
  }

  return (
    <div className="space-y-6 pb-28">
      {/* HEADER */}
      <header className="whv-header-enter flex items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800/80">
        <div className="flex items-center gap-3">
          <div className="whv-flag shrink-0">
            <NzFlagCircle className="h-10 w-10 shadow-md" />
          </div>
          <div>
            <div className="min-h-[28px] sm:min-h-[32px]">
              <AnimatedTitle isHeader />
            </div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              New Zealand • 2027/2028
            </p>
          </div>
        </div>

        <div className="relative flex items-center gap-2">
          <span className="hidden text-sm font-semibold text-zinc-700 dark:text-zinc-200 sm:inline">
            Hello! {displayName}
          </span>

          <button
            type="button"
            onClick={() => setMenuOpen((p) => !p)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 shadow-sm transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#0f1211] dark:text-zinc-200 dark:hover:bg-zinc-800"
            aria-label="Menu"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-full z-50 mt-2 w-52 overflow-hidden rounded-2xl border border-zinc-200 bg-white/95 p-1.5 shadow-2xl backdrop-blur-xl dark:border-zinc-800 dark:bg-[#0f1211]/95">
                <div className="px-3 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 sm:hidden">
                  Hello! {displayName}
                </div>
                {isAdmin && (
                  <Link
                    href="/protected/admin"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                  >
                    <Shield className="h-4 w-4" />
                    Painel Admin
                  </Link>
                )}

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  {theme === "dark" ? (
                    <>
                      <Sun className="h-4 w-4 text-amber-500 dark:text-amber-300" />
                      Modo claro
                    </>
                  ) : (
                    <>
                      <Moon className="h-4 w-4 text-emerald-600" />
                      Modo escuro
                    </>
                  )}
                </button>

                <form action="/auth/signout" method="post" className="w-full">
                  <button
                    type="submit"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    <LogOut className="h-4 w-4" />
                    Sair
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </header>

      {/* TOAST CENTRALIZADO */}
      {savingMsg && (
        <div
          role="status"
          className={`fixed left-1/2 top-16 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-xl border px-4 py-2.5 text-center text-xs font-semibold shadow-2xl backdrop-blur-md ${
            savingMsg.isError
              ? "border-rose-500/40 bg-[#0f1211]/95 text-rose-200"
              : "border-emerald-500/40 bg-[#0f1211]/95 text-emerald-200"
          }`}
        >
          {savingMsg.text}
        </div>
      )}

      {/* TELA INÍCIO */}
      {view === "home" && (
        <div className="space-y-4 text-zinc-100">
          {/* 1. HERO — ECONOMIA ACUMULADA */}
          <section className="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-[#09090b] p-6 text-center text-zinc-50 shadow-[0_20px_50px_rgba(0,0,0,0.55)] sm:p-8">
            <div className="pointer-events-none absolute -right-14 -top-14 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-emerald-950/70 blur-3xl" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-emerald-950/55 via-[#0b1210]/80 to-[#09090b]" />

            <div className="relative z-10 mx-auto max-w-lg">
              <span className="inline-flex items-center rounded-full border border-emerald-500/25 bg-emerald-950/70 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Economia acumulada · NZD
              </span>

              <p className="mt-4 text-4xl font-black tracking-tight text-white tabular-nums sm:text-5xl">
                {formatNzDollar(totalAccumulated)}
              </p>

              <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-zinc-800/90 bg-[#09090b]/80 px-4 py-1.5 text-xs font-medium text-zinc-200 backdrop-blur-sm">
                <span className="tabular-nums">
                  ≈ {brl.format(totalAccumulated * fixed.exchange_rate)}
                </span>
                <span className="text-zinc-600">·</span>
                <span className="tabular-nums text-zinc-400">
                  Cotação {fixed.exchange_rate.toFixed(2)}
                </span>
              </div>
            </div>
          </section>

          {/* 2. RESUMO DO MÊS */}
          <section className="rounded-3xl border border-zinc-800/90 bg-[#0f1211] p-5 text-zinc-100">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Resumo do mês
                </h2>
                <p className="mt-0.5 text-sm font-bold uppercase tracking-wide text-white">
                  {monthLabelNow}
                </p>
              </div>

              <span className="rounded-full border border-emerald-500/25 bg-emerald-950/60 px-3 py-1 text-xs font-semibold tabular-nums text-emerald-300">
                {monthWeeks}/4 semanas
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-zinc-800/90 bg-[#131615] px-2.5 py-3.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Líquido
                </p>
                <p className="mt-1.5 text-sm font-extrabold tabular-nums text-white sm:text-base">
                  {formatNzd(monthNet)}
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-800/90 bg-[#131615] px-2.5 py-3.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Gastos
                </p>
                <p className="mt-1.5 text-sm font-extrabold tabular-nums text-rose-400 sm:text-base">
                  {formatNzd(monthExpenses)}
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-800/90 bg-[#131615] px-2.5 py-3.5 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Economia
                </p>
                <p className="mt-1.5 text-sm font-extrabold tabular-nums text-emerald-400 sm:text-base">
                  {formatNzd(monthSavings)}
                </p>
              </div>
            </div>
          </section>

          {/* 3. ACERTOS REVOLUT */}
          <section className="rounded-3xl border border-zinc-800/90 bg-[#0f1211] p-5 text-zinc-100">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-zinc-800 bg-[#141817] text-zinc-300">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-white">
                    Acertos Revolut
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Grupo de {Math.max(members.length, 3)} pessoas
                  </p>
                </div>
              </div>

              <span className="rounded-full border border-emerald-500/25 bg-emerald-950/60 px-3 py-1 text-xs font-semibold text-emerald-300">
                {Math.abs(myGroupBalance) < 0.01
                  ? "Tudo em dia"
                  : myGroupBalance > 0
                    ? `+${formatNzd(myGroupBalance)} a receber`
                    : `-${formatNzd(Math.abs(myGroupBalance))} a pagar`}
              </span>
            </div>

            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-[#0d1915] px-4 py-3.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                <Check className="h-4 w-4" />
              </span>
              <p className="text-xs leading-relaxed text-zinc-200 sm:text-sm">
                {Math.abs(myGroupBalance) < 0.01
                  ? "Nenhuma pendência entre vocês. As contas do grupo estão zeradas."
                  : myGroupBalance > 0
                    ? `Os teus amigos devem-te ${formatNzd(myGroupBalance)} no acerto consolidado.`
                    : `Deves ${formatNzd(Math.abs(myGroupBalance))} no acerto consolidado do grupo.`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setView("wallet")}
              className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-500/25 bg-[#0e1f19] px-4 py-3.5 text-sm font-semibold text-emerald-300 transition hover:border-emerald-400/40 hover:bg-[#122820]"
            >
              <span>Abrir acerto no Revolut</span>
              <span aria-hidden="true">→</span>
            </button>
          </section>
        </div>
      )}

      {/* TELA ANOTAR */}
      {view === ("notes" as AppView) && (
        <QuickExpenseLogger
          userId={userId}
          members={members}
          monthLabel={monthLabelNow}
          lastWeekTotals={lastWeekTotals}
          onApplyToDraft={handleApplyQuickToDraft}
          onPendingChange={setPendingQuickCount}
          onToast={showMsg}
        />
      )}

      {/* TELA SEMANAS */}
      {view === "weeks" && (
        <div ref={topRef} onKeyDown={handleTopKeyDown} className="space-y-5">
          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-[#0f1211] sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                  Configurações Base (Salário & Câmbio)
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Base semanal líquida:{" "}
                  <strong className="text-emerald-400">{formatNzd(weeklyBase.net)}</strong>
                </p>
              </div>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-[#09090b] dark:text-zinc-100"
              >
                {MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                  Valor/hora (NZD)
                </label>
                <NumberInput value={fixed.hourly_rate} onChange={(v) => saveFixedField("hourly_rate", v)} className={inputClass} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                  Horas/semana
                </label>
                <NumberInput value={fixed.hours_per_week} onChange={(v) => saveFixedField("hours_per_week", v)} allowDecimals={false} className={inputClass} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                  Holiday Pay (ex: 0.08)
                </label>
                <NumberInput value={fixed.holiday_pay_rate} onChange={(v) => saveFixedField("holiday_pay_rate", v)} className={inputClass} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                  Imposto (ex: 0.3175)
                </label>
                <NumberInput value={fixed.tax_rate} onChange={(v) => saveFixedField("tax_rate", v)} className={inputClass} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                  Cotação BRL
                </label>
                <NumberInput value={fixed.exchange_rate} onChange={(v) => saveFixedField("exchange_rate", v)} className={inputClass} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                  Dia pgto (1-7)
                </label>
                <NumberInput value={fixed.payday_weekday} onChange={(v) => saveFixedField("payday_weekday", v)} allowDecimals={false} className={inputClass} />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-[#0f1211] sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                  Gastos da Semana · {monthLabelNow}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
  Semanas registradas: <strong>{monthWeeks}/4</strong> · Pagamentos no mês:{" "}
  {Array.isArray(calendarFridays) ? calendarFridays.length : calendarFridays}
</p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTargetMonth(selectedMonth)}
                className="rounded-lg border border-zinc-300 px-2.5 py-1 text-[11px] font-semibold text-zinc-600 hover:border-rose-500/40 hover:text-rose-400 dark:border-zinc-800 dark:text-zinc-400"
              >
                Zerar mês
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {EXPENSE_FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
                    {f.label}
                  </label>
                  <NumberInput
                    value={draft[f.key]}
                    onChange={(v) => updateDraft(f.key, v)}
                    className={inputClass}
                  />
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <div className="text-xs text-zinc-400">
                Rascunho atual:{" "}
                <strong className="tabular-nums text-white">{formatNzd(weeklyExpenseSum)}</strong>
              </div>
              <button
                type="button"
                onClick={registerWeek}
                className="rounded-xl border border-emerald-400/40 bg-emerald-500 px-4 py-2.5 text-xs font-bold text-[#09090b] transition hover:bg-emerald-400"
              >
                Fechar e Registrar Semana {monthWeeks + 1}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* TELA GRÁFICOS */}
      {view === "charts" && (
        <ChartsAndSummary
          rows={rows}
          exchangeRate={fixed.exchange_rate}
          selectedMonth={selectedMonth}
          onSelectMonth={(m) => {
            setSelectedMonth(m);
            setView("weeks");
          }}
          onRequestDeleteMonth={(m) => setDeleteTargetMonth(m)}
        />
      )}

      {/* TELA CARTEIRA */}
      {view === "wallet" && (
        <WalletManager
          userId={userId}
          exchangeRate={fixed.exchange_rate}
          members={members}
          expenses={quickExpenses}
          totalBudgetSavings={totalAccumulated}
          onRefreshExpenses={refreshQuickExpenses}
          onToast={showMsg}
        />
      )}

      {/* MODAL ENCERRAR MÊS */}
      {showCloseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-[#0f1211] p-5 text-zinc-100 shadow-2xl">
            <h3 className="text-sm font-bold text-white">4 semanas concluídas!</h3>
            <p className="mt-1.5 text-xs text-zinc-400">
              Desejas encerrar <strong className="text-zinc-200">{monthLabelNow}</strong>
              {nextMonth ? ` e avançar para ${formatMonthLabel(nextMonth)}?` : "?"}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCloseModal(false)}
                className="rounded-xl border border-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-300"
              >
                Continuar aqui
              </button>
              <button
                type="button"
                onClick={closeMonthAndAdvance}
                className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-[#09090b]"
              >
                Encerrar mês
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ZERAR MÊS */}
      {deleteTargetMonth && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-[#0f1211] p-5 text-zinc-100 shadow-2xl">
            <h3 className="text-sm font-bold text-white">
              Zerar {formatMonthLabel(deleteTargetMonth)}?
            </h3>
            <p className="mt-1.5 text-xs text-zinc-400">
              Isto limpa as semanas e gastos registados desse mês.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetMonth(null)}
                className="rounded-xl border border-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => confirmResetMonth(deleteTargetMonth)}
                className="rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-bold text-white"
              >
                Zerar mês
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomToolbar
        activeView={view}
        onSelectView={setView}
        pendingCount={pendingQuickCount}
      />
    </div>
  );
}