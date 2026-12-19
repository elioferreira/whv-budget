"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Shield,
  LogOut,
  Sun,
  Moon,
  Plus,
  Users,
  Wallet,
  CalendarDays,
  TrendingUp,
  Check,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  computeWeeklyBase, formatMonthLabel, MONTHS, paydaysInMonth,
} from "@/lib/calc";
import type {
  FixedData, GroupMember, MonthEntry, MonthRow, QuickCategoryKey, QuickExpenseItem,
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
  "w-full rounded-lg border border-zinc-700/80 bg-zinc-950/70 px-3 py-1.5 text-right text-sm font-medium tabular-nums text-zinc-100 shadow-inner transition focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20";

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

function AnimatedTitle() {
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

  return (
    <span className="inline-block text-xl font-bold leading-none tracking-tight text-white sm:text-2xl">
      {fullText.slice(0, visibleCount)}
      {visibleCount < fullText.length && (
        <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-sky-400 align-middle" />
      )}
    </span>
  );
}

function NzFlagCircle({ className = "h-10 w-10" }: { className?: string }) {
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
      <circle cx="30" cy="30" r="29" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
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
  const [openSplitFromHome, setOpenSplitFromHome] = useState(false);
  const [lastWeekTotals, setLastWeekTotals] = useState<Record<QuickCategoryKey, number>>({
    fuel: 0, camping: 0, food: 0, internet: 0, leisure: 0, contingencies: 0,
  });
  const [cdiAnnualPct, setCdiAnnualPct] = useState(13.65);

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
    try {
      const savedCdi = localStorage.getItem("whv:wallet_cdi");
      if (savedCdi) {
        const v = parseNumber(savedCdi);
        if (v > 0) setCdiAnnualPct(v);
      }
    } catch {}
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try { localStorage.setItem("whv:theme", next); } catch {}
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
            profs.map((p) => {
              const raw = (p.email as string)?.split("@")[0] || "Amigo";
              const name = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
              return {
                id: String(p.id),
                name,
                email: String(p.email ?? ""),
                revtag: p.revtag ? String(p.revtag) : null,
              };
            })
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
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`whv:quick:${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const pending = parsed.filter((it) => !it.week_processed);
          setPendingQuickCount(pending.length);
        }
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
    try { localStorage.setItem(`whv:draft:${userId}`, JSON.stringify(draft)); } catch {}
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
      } catch { localSnaps = {}; }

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
          nextSnaps[r.month] = { acc_gross: accGross, acc_holiday_pay: accHoliday, acc_tax: accTax, acc_net: accNet };
        } else if (snap) {
          accGross = snap.acc_gross;
          accHoliday = snap.acc_holiday_pay;
          accTax = snap.acc_tax;
          accNet = snap.acc_net;
          toPersist.push({
            month: r.month,
            entry: {
              month: r.month, weeks,
              acc_gross: accGross, acc_holiday_pay: accHoliday, acc_tax: accTax, acc_net: accNet,
              fuel: Number(r.fuel ?? 0), camping: Number(r.camping ?? 0), food: Number(r.food ?? 0),
              internet: Number(r.internet ?? 0), leisure: Number(r.leisure ?? 0), contingencies: Number(r.contingencies ?? 0),
            },
          });
        } else if (weeks > 0) {
          accGross = base.gross * weeks;
          accHoliday = base.holidayPay * weeks;
          accTax = base.tax * weeks;
          accNet = base.net * weeks;
          nextSnaps[r.month] = { acc_gross: accGross, acc_holiday_pay: accHoliday, acc_tax: accTax, acc_net: accNet };
          toPersist.push({
            month: r.month,
            entry: {
              month: r.month, weeks,
              acc_gross: accGross, acc_holiday_pay: accHoliday, acc_tax: accTax, acc_net: accNet,
              fuel: Number(r.fuel ?? 0), camping: Number(r.camping ?? 0), food: Number(r.food ?? 0),
              internet: Number(r.internet ?? 0), leisure: Number(r.leisure ?? 0), contingencies: Number(r.contingencies ?? 0),
            },
          });
        }

        map[r.month] = {
          month: r.month, weeks,
          acc_gross: accGross, acc_holiday_pay: accHoliday, acc_tax: accTax, acc_net: accNet,
          fuel: Number(r.fuel ?? 0), camping: Number(r.camping ?? 0), food: Number(r.food ?? 0),
          internet: Number(r.internet ?? 0), leisure: Number(r.leisure ?? 0), contingencies: Number(r.contingencies ?? 0),
        };
      });

      try { localStorage.setItem(`whv:snaps:${userId}`, JSON.stringify(nextSnaps)); } catch {}
      setEntries(map);
      setLoading(false);

      for (const item of toPersist) {
        const e = item.entry;
        const payloadFull = {
          month: e.month, weeks: e.weeks,
          acc_gross: e.acc_gross ?? null, acc_holiday_pay: e.acc_holiday_pay ?? null,
          acc_tax: e.acc_tax ?? null, acc_net: e.acc_net ?? null,
          fuel: e.fuel, camping: e.camping, food: e.food, internet: e.internet,
          leisure: e.leisure, contingencies: e.contingencies, user_id: userId,
        };
        const { error } = await supabase.from("monthly_entries").upsert(payloadFull, { onConflict: "user_id,month" });
        if (error) {
          await supabase.from("monthly_entries").upsert(
            {
              month: e.month, weeks: e.weeks, fuel: e.fuel, camping: e.camping,
              food: e.food, internet: e.internet, leisure: e.leisure, contingencies: e.contingencies, user_id: userId,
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
    month: selectedMonth, weeks: 0, fuel: 0, camping: 0, food: 0, internet: 0, leisure: 0, contingencies: 0,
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

  function changeView(nextView: AppView) {
    setView(nextView);
    if (nextView === "home" || nextView === "wallet") {
      refreshQuickExpenses();
    }
  }

  function saveSnapshotLocal(month: string, entry: MonthEntry) {
    try {
      const raw = localStorage.getItem(`whv:snaps:${userId}`);
      const snaps: Record<string, Snapshot> = raw ? JSON.parse(raw) : {};
      if (entry.acc_net !== undefined && entry.acc_gross !== undefined && entry.acc_holiday_pay !== undefined && entry.acc_tax !== undefined) {
        snaps[month] = {
          acc_gross: entry.acc_gross, acc_holiday_pay: entry.acc_holiday_pay,
          acc_tax: entry.acc_tax, acc_net: entry.acc_net,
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
        user_id: userId, gross_weekly: grossW, tax_weekly: grossW * next.tax_rate,
        fixed_expenses_weekly: 0, ...next,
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
      month: entry.month, weeks: entry.weeks,
      acc_gross: entry.acc_gross ?? null, acc_holiday_pay: entry.acc_holiday_pay ?? null,
      acc_tax: entry.acc_tax ?? null, acc_net: entry.acc_net ?? null,
      fuel: entry.fuel, camping: entry.camping, food: entry.food,
      internet: entry.internet, leisure: entry.leisure, contingencies: entry.contingencies,
      user_id: userId,
    };
    const { error } = await supabase.from("monthly_entries").upsert(payloadFull, { onConflict: "user_id,month" });
    if (error) {
      const { error: fallbackError } = await supabase.from("monthly_entries").upsert(
        {
          month: entry.month, weeks: entry.weeks, fuel: entry.fuel, camping: entry.camping,
          food: entry.food, internet: entry.internet, leisure: entry.leisure,
          contingencies: entry.contingencies, user_id: userId,
        },
        { onConflict: "user_id,month" }
      );
      if (fallbackError) showMsg(`Erro ao salvar: ${fallbackError.message}`, true);
      else showMsg(msg, false);
    } else showMsg(msg, false);
  }

  async function registerWeek() {
    const nextWeeks = Number(currentEntry.weeks || 0) + 1;
    const baseGross = currentEntry.acc_gross !== undefined ? currentEntry.acc_gross : weeklyBase.gross * currentEntry.weeks;
    const baseHoliday = currentEntry.acc_holiday_pay !== undefined ? currentEntry.acc_holiday_pay : weeklyBase.holidayPay * currentEntry.weeks;
    const baseTax = currentEntry.acc_tax !== undefined ? currentEntry.acc_tax : weeklyBase.tax * currentEntry.weeks;
    const baseNet = currentEntry.acc_net !== undefined ? currentEntry.acc_net : weeklyBase.net * currentEntry.weeks;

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
      month, weeks: 0, acc_gross: undefined, acc_holiday_pay: undefined,
      acc_tax: undefined, acc_net: undefined,
      fuel: 0, camping: 0, food: 0, internet: 0, leisure: 0, contingencies: 0,
    };
    setEntries((prev) => ({ ...prev, [month]: updated }));
    saveSnapshotLocal(month, updated);

    const { error } = await supabase.from("monthly_entries").upsert(
      {
        ...updated, acc_gross: null, acc_holiday_pay: null,
        acc_tax: null, acc_net: null, user_id: userId,
      },
      { onConflict: "user_id,month" }
    );

    if (error) {
      await supabase.from("monthly_entries").upsert(
        {
          month, weeks: 0, fuel: 0, camping: 0, food: 0,
          internet: 0, leisure: 0, contingencies: 0, user_id: userId,
        },
        { onConflict: "user_id,month" }
      );
    }
    setDeleteTargetMonth(null);
    showMsg(error ? `${formatMonthLabel(month)} zerado (localmente)` : `${formatMonthLabel(month)} zerado com sucesso`);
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
    showMsg(`${count} ${count === 1 ? "gasto enviado" : "gastos enviados"} para Gastos Semanais de ${formatMonthLabel(selectedMonth)}!`);
  }

  const totalAccumulated = rows.at(-1)?.accumulated ?? 0;
  const monthLabelNow = formatMonthLabel(selectedMonth);
  const monthNet = selectedRow?.net ?? 0;
  const monthExpenses = selectedRow?.totalExpenses ?? 0;
  const monthSavings = selectedRow?.savings ?? 0;
  const monthWeeks = currentEntry.weeks ?? 0;

  // Rendimento estimado (CDI)
  const totalBrl = totalAccumulated * fixed.exchange_rate;
  const yield100 = totalBrl * (cdiAnnualPct / 100);
  const yield120 = yield100 * 1.2;
  const monthly100 = yield100 / 12;
  const monthly120 = yield120 / 12;

  if (loading) {
    return <p className="p-6 text-sm text-zinc-500">Carregando orçamento...</p>;
  }

  return (
    <div className="relative space-y-6 pb-28">
      {/* HEADER */}
      <header className="whv-header-enter relative z-[60] flex items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="whv-flag shrink-0">
            <NzFlagCircle className="h-10 w-10 shadow-md" />
          </div>
          <div className="flex flex-col justify-center">
            <div className="min-h-[24px]">
              <AnimatedTitle />
            </div>
            <p className="mt-0.5 text-[10px] font-medium leading-none text-zinc-400">
              New Zealand • 2027/2028
            </p>
          </div>
        </div>

        {/* PÍLULA "OLÁ, NOME" COMO MENU */}
        <div className="relative z-[70]">
          <button
            type="button"
            onClick={() => setMenuOpen((p) => !p)}
            className="rounded-full border border-zinc-800 bg-zinc-900/70 px-3.5 py-1.5 text-xs font-semibold text-zinc-100 shadow-sm transition hover:bg-zinc-800"
          >
            Olá, {displayName}
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-[80]"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-full z-[100] mt-2 w-56 overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 p-1.5 shadow-2xl">
                <div className="border-b border-zinc-800 px-3 py-2">
                  <p className="text-xs font-bold text-zinc-100">Olá, {displayName}</p>
                  <p className="text-[11px] text-zinc-500">Conta WHV Finance</p>
                </div>

                {isAdmin && (
                  <Link
                    href="/protected/admin"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-emerald-400 transition hover:bg-emerald-500/10"
                  >
                    <Shield className="h-4 w-4" />
                    Painel Admin
                  </Link>
                )}

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
                >
                  {theme === "dark" ? (
                    <>
                      <Sun className="h-4 w-4 text-amber-400" />
                      Modo claro
                    </>
                  ) : (
                    <>
                      <Moon className="h-4 w-4 text-indigo-400" />
                      Modo escuro
                    </>
                  )}
                </button>

                <form action="/auth/signout" method="post" className="w-full">
                  <button
                    type="submit"
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-red-400 transition hover:bg-red-500/10"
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

      {/* TOAST */}
      {savingMsg && (
        <div
          role="status"
          className={`fixed left-1/2 top-16 z-[110] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-xl border px-4 py-2.5 text-center text-xs font-semibold shadow-2xl backdrop-blur-md ${
            savingMsg.isError
              ? "border-red-500/40 bg-zinc-900/95 text-red-200"
              : "border-sky-500/40 bg-zinc-900/95 text-sky-200"
          }`}
        >
          {savingMsg.text}
        </div>
      )}

      {/* TELA INÍCIO */}
      {view === "home" && (
        <div className="space-y-5">
          {/* ECONOMIA ACUMULADA — MAIS CENTRALIZADA */}
          <section className="flex flex-col items-center justify-center px-4 pt-12 pb-4 text-center">
            <p className="text-xs font-semibold text-zinc-400">
              Economia acumulada · NZD
            </p>
            <p className="mt-2 text-4xl font-black tracking-tight text-white sm:text-5xl">
              {formatNzDollar(totalAccumulated)}
            </p>
            <p className="mt-1.5 text-sm font-semibold text-zinc-300">
              {brl.format(totalAccumulated * fixed.exchange_rate)}
            </p>
          </section>

          {/* DOTS ESTILO REVOLUT + ESPAÇO PARA BAIXO */}
          <div className="flex items-center justify-center gap-1.5 py-2">
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
            <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
            <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
            <span className="h-1.5 w-1.5 rounded-full bg-white/30" />
          </div>

          {/* 3 BOTÕES REDONDOS MAIS ABAIXO */}
          <div className="mx-auto grid max-w-xs grid-cols-3 gap-3 pt-4 pb-2">
            <button
              type="button"
              onClick={() => {
                setOpenSplitFromHome(false);
                changeView("logger");
              }}
              className="flex flex-col items-center gap-1.5"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-sky-400/30 bg-sky-500/15 text-sky-300 shadow-sm transition hover:bg-sky-500/25">
                <Plus className="h-6 w-6" />
              </span>
              <span className="text-xs font-medium text-zinc-200">Anotar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenSplitFromHome(true);
                changeView("logger");
              }}
              className="flex flex-col items-center gap-1.5"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-sky-400/30 bg-sky-500/15 text-sky-300 shadow-sm transition hover:bg-sky-500/25">
                <Users className="h-6 w-6" />
              </span>
              <span className="text-xs font-medium text-zinc-200">Dividir</span>
            </button>

            <button
              type="button"
              onClick={() => changeView("wallet")}
              className="flex flex-col items-center gap-1.5"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-sky-400/30 bg-sky-500/15 text-sky-300 shadow-sm transition hover:bg-sky-500/25">
                <Wallet className="h-6 w-6" />
              </span>
              <span className="text-xs font-medium text-zinc-200">Carteira</span>
            </button>
          </div>

          {/* RESUMO DO MÊS COM PALETA COLORIDA */}
          <section className="rounded-2xl border border-sky-500/30 bg-gradient-to-b from-sky-950/40 to-zinc-900/90 p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-sky-500/30 bg-sky-500/15 text-sky-300">
                <CalendarDays className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-white">Resumo do mês</p>
                <p className="text-[11px] text-sky-200/60">
                  {monthLabelNow} · {monthWeeks}/{calendarFridays} semanas
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-sky-500/20 bg-sky-500/10 py-2">
                <p className="text-[11px] text-sky-300/80">Líquido</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-sky-300">
                  {formatNzDollar(monthNet)}
                </p>
              </div>
              <div className="rounded-xl border border-red-500/20 bg-red-500/10 py-2">
                <p className="text-[11px] text-red-300/80">Gastos</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-red-400">
                  {formatNzDollar(monthExpenses)}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 py-2">
                <p className="text-[11px] text-emerald-300/80">Economia</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-400">
                  {formatNzDollar(monthSavings)}
                </p>
              </div>
            </div>
          </section>

          {/* RENDIMENTO ESTIMADO COM PALETA COLORIDA */}
          <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-950/40 to-zinc-900/90 p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-white">Rendimento estimado</p>
                  <p className="text-[11px] text-emerald-200/60">
                    {brl.format(totalBrl)} no CDI · {cdiAnnualPct.toFixed(2).replace(".", ",")}% a.a.
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                CDI
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3">
                <p className="text-[11px] text-emerald-200/70">100% do CDI</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-emerald-400">
                  +{brl.format(yield100)}
                </p>
                <p className="text-[10px] text-zinc-400">
                  em 12 meses · ~{brl.format(monthly100)}/mês
                </p>
              </div>

              <div className="rounded-xl border border-teal-500/20 bg-teal-500/10 p-3">
                <p className="text-[11px] text-teal-200/70">120% do CDI</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-teal-300">
                  +{brl.format(yield120)}
                </p>
                <p className="text-[10px] text-zinc-400">
                  em 12 meses · ~{brl.format(monthly120)}/mês
                </p>
              </div>
            </div>

            <p className="mt-3 text-[10px] leading-snug text-zinc-500">
              Estimativa bruta, antes de IR, com o CDI de {cdiAnnualPct.toFixed(2).replace(".", ",")}% a.a. constante.
            </p>
          </section>
        </div>
      )}

      {/* TELA ANOTAR */}
      {view === "logger" && (
        <QuickExpenseLogger
          userId={userId}
          members={members}
          monthLabel={monthLabelNow}
          lastWeekTotals={lastWeekTotals}
          onApplyToDraft={handleApplyQuickToDraft}
          onPendingChange={setPendingQuickCount}
          onToast={showMsg}
          onExpensesChanged={refreshQuickExpenses}
          initialSplitOpen={openSplitFromHome}
        />
      )}

      {/* TELA SEMANAS */}
      {view === "weeks" && (
        <div ref={topRef} onKeyDown={handleTopKeyDown} className="space-y-4">
          <section className="flex items-center justify-between rounded-2xl border border-teal-500/30 bg-gradient-to-b from-teal-950/40 to-zinc-900/90 p-4 shadow-sm">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-300">
              Selecione o Mês
            </span>
            <div className="flex items-center gap-2 rounded-xl border border-teal-500/40 bg-zinc-950/80 px-3 py-2">
              <CalendarDays className="h-4 w-4 text-teal-300" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-sm font-semibold text-zinc-100 focus:outline-none"
              >
                {MONTHS.map((m) => (
                  <option key={m} value={m} className="bg-zinc-900 text-zinc-100">
                    {formatMonthLabel(m)}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* GANHOS SEMANAIS */}
          <div className="rounded-2xl border border-blue-500/30 bg-gradient-to-b from-blue-950/50 to-zinc-900/90 p-5 shadow-sm">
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
              <div className="grid grid-cols-[1fr_105px] items-center gap-3 border-t border-blue-500/20 pt-3">
                <span className="font-medium text-zinc-200">Salário bruto</span>
                <span className="text-right font-semibold tabular-nums text-zinc-100">
                  {formatNzd(weeklyBase.gross)}
                </span>
              </div>
              <div className="grid grid-cols-[1fr_105px] items-center gap-3">
                <span className="text-xs leading-tight text-zinc-300 sm:text-sm">
                  Holiday Pay{" "}
                  <span className="text-blue-300">
                    +{formatNzd(weeklyBase.holidayPay)}
                  </span>
                </span>
                <NumberInput
                  value={Number((fixed.holiday_pay_rate * 100).toFixed(2))}
                  onChange={(v) => saveFixedField("holiday_pay_rate", v / 100)}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-[1fr_105px] items-center gap-3">
                <span className="text-xs leading-tight text-zinc-300 sm:text-sm">
                  Imposto{" "}
                  <span className="text-blue-300">
                    -{formatNzd(weeklyBase.tax)}
                  </span>
                </span>
                <NumberInput
                  value={Number((fixed.tax_rate * 100).toFixed(2))}
                  onChange={(v) => saveFixedField("tax_rate", v / 100)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-lg bg-blue-500/10 px-3 py-2.5">
              <span className="text-xs font-bold uppercase tracking-wide text-blue-300">
                Salário líquido
              </span>
              <span className="text-sm font-bold tabular-nums text-blue-200">
                {formatNzd(weeklyBase.net)}
              </span>
            </div>
          </div>

          {/* GASTOS SEMANAIS */}
          <div className="rounded-2xl border border-red-500/30 bg-gradient-to-b from-red-950/50 to-zinc-900/90 p-5 shadow-sm">
            <div className="mb-4 border-b border-red-500/30 pb-2 text-center">
              <h2 className="text-xs font-bold uppercase tracking-wider text-red-300">
                Gastos Semanais ({monthLabelNow})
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

          {/* SEMANAS REGISTRADAS */}
          <div className="rounded-2xl border border-teal-500/30 bg-gradient-to-b from-teal-950/50 to-zinc-900/90 p-4 shadow-sm">
            <div className="flex items-center justify-between rounded-lg bg-teal-500/10 px-3 py-2 text-xs">
              <span className="text-teal-200/80">Semanas registradas</span>
              <div className="flex items-center gap-1.5">
                {Array.from({ length: calendarFridays }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-2 w-2 rounded-full transition-all duration-300 ${
                      idx < currentEntry.weeks
                        ? "scale-110 bg-teal-300 shadow-[0_0_8px_rgba(45,212,191,0.6)]"
                        : "border border-teal-400/60 bg-zinc-950/60"
                    }`}
                  />
                ))}
                <span className="ml-1 text-xs font-semibold tabular-nums text-teal-100">
                  {currentEntry.weeks}/{calendarFridays}
                </span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-teal-500/20 bg-zinc-950/40 px-2.5 py-2 text-center text-[11px]">
              <div>
                <p className="text-zinc-500">Líquido</p>
                <p className="mt-0.5 font-bold tabular-nums text-sky-400">
                  {formatNzd(monthNet)}
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Gastos</p>
                <p className="mt-0.5 font-bold tabular-nums text-red-400">
                  {formatNzd(monthExpenses)}
                </p>
              </div>
              <div>
                <p className="text-zinc-500">Economia</p>
                <p className="mt-0.5 font-bold tabular-nums text-emerald-400">
                  {formatNzd(monthSavings)}
                </p>
              </div>
            </div>

            <p className="mt-3 text-center text-[11px] leading-snug text-zinc-400">
              Preencha os gastos e registre a semana. Use Avançar mês para ir ao próximo.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                onClick={registerWeek}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-teal-400/50 bg-teal-500/15 px-3 text-xs font-semibold text-teal-200 transition hover:bg-teal-500/25"
              >
                <Check className="h-3.5 w-3.5" />
                Registrar Semana
              </button>
              <button
                onClick={closeMonthAndAdvance}
                disabled={!nextMonth}
                className="flex h-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900/60 px-3 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Avançar mês →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TELA GRÁFICOS */}
      {view === "charts" && (
        <ChartsAndSummary
          rows={rows}
          selectedMonth={selectedMonth}
          onSelectMonth={setSelectedMonth}
          onRequestDeleteMonth={setDeleteTargetMonth}
          exchangeRate={fixed.exchange_rate}
        />
      )}

      {/* TELA CARTEIRA */}
      {view === "wallet" && (
        <WalletManager
          userId={userId}
          members={members}
          expenses={quickExpenses}
          exchangeRate={fixed.exchange_rate}
          totalBudgetSavings={totalAccumulated}
          onToast={showMsg}
          onRefreshExpenses={refreshQuickExpenses}
        />
      )}

      {/* MODAIS */}
      {showCloseModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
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
              >
                ✕
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              Você já registrou <strong>{currentEntry.weeks} semanas</strong> em {formatMonthLabel(selectedMonth)} ({calendarFridays} sextas no mês).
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
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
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
              >
                ✕
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              Apagar todas as semanas e gastos de <strong>{formatMonthLabel(deleteTargetMonth)}</strong>?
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
                Sim, apagar
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomToolbar
        activeView={view}
        onSelectView={changeView}
        pendingCount={pendingQuickCount}
      />
    </div>
  );
}