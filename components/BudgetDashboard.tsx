"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Shield,
  LogOut,
  Sun,
  Moon,
  Users,
  Check,
  CreditCard,
  FilePlus2,
  Fuel,
  Tent,
  ShoppingCart,
  Wifi,
  Sparkles,
  Package,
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
  exchange_rate: 3.03,
  payday_weekday: 5,
};

const EXPENSE_FIELDS: {
  key: "fuel" | "camping" | "food" | "internet" | "leisure" | "contingencies";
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

function resolveMemberName(email?: string | null, fullName?: string | null) {
  const e = (email || "").toLowerCase();
  if (e.includes("elielton")) return "Elielton";
  if (e.includes("kamille")) return "Kamille";
  if (e.includes("ygor")) return "Ygor";
  if (fullName && fullName.trim()) return fullName.trim();
  const raw = e.split("@")[0] || "Amigo";
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

function parseNumber(str: string): number {
  const cleaned = str.replace(",", ".").replace(/[^0-9.-]/g, "");
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

function formatDisplay(
  num: number,
  mode: "currency" | "percent" | "integer"
): string {
  if (mode === "integer") return String(Math.round(num || 0));
  if (mode === "currency") return (Number(num) || 0).toFixed(2).replace(".", ",");
  // percent: mostra 8 ou 31,74 (sem forçar ,00)
  return String(Number((Number(num) || 0).toFixed(2))).replace(".", ",");
}

function NumberInput({
  value,
  onChange,
  className = "",
  mode = "currency",
  disabled = false,
}: {
  value: number;
  onChange: (val: number) => void;
  className?: string;
  mode?: "currency" | "percent" | "integer";
  disabled?: boolean;
}) {
  const [text, setText] = useState(() => formatDisplay(value, mode));

  useEffect(() => {
    const parsed = parseNumber(text);
    if (parsed !== value) setText(formatDisplay(value, mode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, mode]);

  const allowDecimals = mode !== "integer";

  return (
    <input
      type="text"
      inputMode={allowDecimals ? "decimal" : "numeric"}
      placeholder={mode === "currency" ? "0,00" : "0"}
      value={text}
      disabled={disabled}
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
        setText(formatDisplay(num, mode));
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

function BrandLogo({
  animate = true,
  large = false,
}: {
  animate?: boolean;
  large?: boolean;
}) {
  const fullText = "WHVFinance";
  const [visibleCount, setVisibleCount] = useState(
    animate ? 0 : fullText.length
  );

  useEffect(() => {
    if (!animate) {
      setVisibleCount(fullText.length);
      return;
    }
    setVisibleCount(0);
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      setVisibleCount(i);
      if (i >= fullText.length) clearInterval(timer);
    }, 80);
    return () => clearInterval(timer);
  }, [animate]);

  const shown = fullText.slice(0, visibleCount);
  const whvPart = shown.slice(0, 3);
  const financePart = shown.slice(3);

  return (
    <div className="inline-flex select-none flex-col items-stretch">
      <div
        className={`flex items-baseline whitespace-nowrap leading-none tracking-[-0.02em] ${
          large ? "text-4xl sm:text-5xl" : "text-[22px] sm:text-[26px]"
        }`}
      >
        <span className="bg-gradient-to-b from-zinc-50 via-zinc-300 to-zinc-500 bg-clip-text font-extrabold text-transparent">
          {whvPart}
        </span>
        <span className="bg-gradient-to-b from-zinc-200 via-zinc-400 to-zinc-600 bg-clip-text font-light text-transparent">
          {financePart}
        </span>
        {visibleCount < fullText.length && (
          <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-zinc-300 align-middle" />
        )}
      </div>

      <div
        className={`relative mt-0.5 flex w-full items-center justify-between bg-gradient-to-b from-zinc-300 to-zinc-500 bg-clip-text font-medium leading-none tracking-[0.04em] text-transparent ${
          large ? "text-xs sm:text-sm" : "text-[9.5px] sm:text-[10.5px]"
        }`}
      >
        <span>New Zealand</span>
        <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 opacity-70">
          •
        </span>
        <span>2027/2028</span>
      </div>
    </div>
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
  const [walletTab, setWalletTab] = useState<"brasil" | "amigos">("brasil");
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [pendingQuickCount, setPendingQuickCount] = useState(0);
  const [openSplitFromHome, setOpenSplitFromHome] = useState(false);
  const [lastWeekTotals, setLastWeekTotals] = useState<Record<QuickCategoryKey, number>>({
    fuel: 0, camping: 0, food: 0, internet: 0, leisure: 0, contingencies: 0,
  });
  const [goalBrlText, setGoalBrlText] = useState("100000");

  const [fixed, setFixed] = useState<FixedData>(DEFAULT_FIXED);
  const [entries, setEntries] = useState<Record<string, MonthEntry>>({});
  const [selectedMonth, setSelectedMonth] = useState<string>("2027-09");
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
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
    const savedGoal = localStorage.getItem(`whv:home_goal_brl:${userId}`);
    if (savedGoal) setGoalBrlText(savedGoal);
  }, [userId]);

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

  function editGoalBrl() {
    const cur = goalBrlText || "100000";
    const input = window.prompt("Definir meta (R$):", cur);
    if (!input) return;
    const val = parseNumber(input);
    if (val <= 0) return;
    const str = String(Math.round(val));
    setGoalBrlText(str);
    try {
      localStorage.setItem(`whv:home_goal_brl:${userId}`, str);
    } catch {}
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
          supabase.from("profiles").select("*"),
          supabase.from("quick_expenses").select("*").order("created_at", { ascending: false }),
        ]);

        if (profs) {
          setMembers(
            profs.map((p) => ({
              id: String(p.id),
              name: resolveMemberName(p.email as string, p.full_name as string | undefined),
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
          exchange_rate: Number(fixedRow.exchange_rate ?? 3.03),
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

  useEffect(() => {
    const nextPending = Math.min(Math.max(1, calendarFridays), (currentEntry.weeks || 0) + 1);
    setSelectedWeek(nextPending);
  }, [selectedMonth, currentEntry.weeks, calendarFridays]);

  const isSelectedWeekRegistered = selectedWeek <= currentEntry.weeks;
  const weeklyExpenseSum = EXPENSE_FIELDS.reduce((sum, f) => sum + Number(draft[f.key] || 0), 0);

  function showMsg(text: string, isError = false) {
    setSavingMsg({ text, isError });
    setTimeout(() => setSavingMsg(null), 3200);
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
    if (currentEntry.weeks >= calendarFridays) {
      showMsg("Todas as semanas deste mês já foram registradas");
      return;
    }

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
  const totalBrlAccumulated = totalAccumulated * fixed.exchange_rate;
  const monthLabelNow = formatMonthLabel(selectedMonth);
  const monthNet = selectedRow?.net ?? 0;
  const monthExpenses = selectedRow?.totalExpenses ?? 0;
  const monthSavings = selectedRow?.savings ?? 0;

  const goalBrl = Math.max(1, parseNumber(goalBrlText) || 100000);
  const goalProgress = Math.min(100, Math.max(0, (totalBrlAccumulated / goalBrl) * 100));

  const friendsHomeSummary = useMemo(() => {
    const map: Record<string, { theyOwe: number; iOwe: number }> = {};

    quickExpenses.forEach((ex) => {
      if (ex.settled) return;
      if (!ex.split_with || ex.split_with.length === 0) return;
      const participants = Array.from(new Set([ex.paid_by, ...ex.split_with]));
      if (participants.length < 2) return;
      const share = Number(ex.amount) / participants.length;

      if (ex.paid_by === userId) {
        participants.forEach((pid) => {
          if (pid === userId) return;
          if (!map[pid]) map[pid] = { theyOwe: 0, iOwe: 0 };
          map[pid].theyOwe += share;
        });
      } else if (participants.includes(userId)) {
        const payer = ex.paid_by;
        if (!map[payer]) map[payer] = { theyOwe: 0, iOwe: 0 };
        map[payer].iOwe += share;
      }
    });

    let totalToPay = 0;
    let totalToReceive = 0;
    let count = 0;
    let topPayName = "";
    let topPayAmount = 0;
    let topReceiveName = "";
    let topReceiveAmount = 0;

    Object.entries(map).forEach(([friendId, data]) => {
      const net = data.theyOwe - data.iOwe;
      if (Math.abs(net) < 0.01) return;
      count++;
      const member = members.find((m) => m.id === friendId);
      const name = member ? resolveMemberName(member.email, member.name) : "Amigo";

      if (net < 0) {
        const amt = Math.abs(net);
        totalToPay += amt;
        if (amt > topPayAmount) {
          topPayAmount = amt;
          topPayName = name;
        }
      } else {
        totalToReceive += net;
        if (net > topReceiveAmount) {
          topReceiveAmount = net;
          topReceiveName = name;
        }
      }
    });

    return {
      totalToPay,
      totalToReceive,
      count,
      topPayName,
      topReceiveName,
    };
  }, [quickExpenses, members, userId]);

  if (loading) {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-zinc-950">
        <div className="flex flex-col items-center">
          <BrandLogo animate={false} large />
        </div>
      </div>
    );
  }

  return (
    <div className="relative space-y-5 pb-44">
      {/* HEADER */}
      <header className="whv-header-enter relative z-[60] flex items-center justify-between gap-3 border-b border-zinc-900 pb-4">
        <BrandLogo animate />

        <div className="relative z-[70]">
          <button
            type="button"
            onClick={() => setMenuOpen((p) => !p)}
            className="rounded-full border border-zinc-800 bg-zinc-900/80 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-zinc-800"
          >
            Olá, {displayName}
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-[80]" onClick={() => setMenuOpen(false)} />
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
      {savingMsg !== null && (
        <div
          role="status"
          className={`whv-toast fixed bottom-[calc(env(safe-area-inset-bottom,0px)+96px)] left-1/2 z-[110] w-auto max-w-[85vw] -translate-x-1/2 rounded-2xl border px-4 py-2.5 text-center text-xs font-semibold shadow-[0_12px_32px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-xl ${
            savingMsg.isError
              ? "border-red-400/40 bg-zinc-900/90 text-red-200"
              : "border-zinc-300/30 bg-zinc-900/90"
          }`}
        >
          {savingMsg.isError ? (
            savingMsg.text
          ) : (
            <span className="bg-gradient-to-b from-zinc-50 via-zinc-200 to-zinc-400 bg-clip-text font-bold text-transparent">
              {savingMsg.text}
            </span>
          )}
        </div>
      )}

      {/* TELA INÍCIO */}
      {view === "home" && (
        <div className="space-y-4">
          <section className="whv-luxury-card flex min-h-[280px] flex-col justify-between rounded-3xl border border-zinc-700/50 p-6 shadow-2xl sm:min-h-[320px] sm:p-8">
            <div className="relative z-10 flex flex-1 flex-col items-center justify-center text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-300">
                Economia acumulada · NZD
              </p>

              <p className="mt-4 whitespace-nowrap text-[36px] font-black leading-none tracking-tight text-white sm:text-6xl">
                {formatNzDollar(totalAccumulated)}
              </p>

              <p className="mt-2.5 text-xs font-medium text-zinc-300">
                ≈ {brl.format(totalBrlAccumulated)} · NZD/BRL
              </p>
            </div>

            <div className="relative z-10 mt-7 border-t border-white/10 pt-4">
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800/80">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-zinc-400 via-zinc-100 to-zinc-400 transition-all"
                  style={{ width: `${Math.max(2, goalProgress)}%` }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-zinc-400">
                <span>R$ 10.000</span>
                <button
                  type="button"
                  onClick={editGoalBrl}
                  className="text-zinc-200 underline decoration-zinc-600 underline-offset-2 hover:text-white"
                >
                  Meta
                </button>
                <span>{brl.format(goalBrl)}</span>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => {
                setOpenSplitFromHome(false);
                changeView("logger");
              }}
              className="flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-3 text-zinc-200 shadow-sm transition hover:bg-zinc-900"
            >
              <FilePlus2 className="h-6 w-6 text-zinc-300" />
              <span className="text-xs font-semibold">Anotar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setWalletTab("brasil");
                changeView("wallet");
              }}
              className="flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-3 text-zinc-200 shadow-sm transition hover:bg-zinc-900"
            >
              <CreditCard className="h-6 w-6 text-zinc-300" />
              <span className="text-xs font-semibold">Carteira</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setWalletTab("amigos");
                changeView("wallet");
              }}
              className="flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-3 text-zinc-200 shadow-sm transition hover:bg-zinc-900"
            >
              <Users className="h-6 w-6 text-zinc-300" />
              <span className="text-xs font-semibold">Amigos</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => changeView("weeks")}
            className="block w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 text-left shadow-sm transition hover:bg-zinc-900"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">Resumo do mês</h2>
              <span className="rounded-full border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[10px] font-semibold text-zinc-300">
                {monthLabelNow} · {currentEntry.weeks ?? 0}/{calendarFridays} semanas
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                  Líquido
                </p>
                <p className="mt-1 whitespace-nowrap text-[11px] font-bold tabular-nums text-sky-400 sm:text-sm">
                  {formatNzDollar(monthNet)}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                  Gastos
                </p>
                <p className="mt-1 whitespace-nowrap text-[11px] font-bold tabular-nums text-red-400 sm:text-sm">
                  {formatNzDollar(monthExpenses)}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
                <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                  Economia
                </p>
                <p className="mt-1 whitespace-nowrap text-[11px] font-bold tabular-nums text-emerald-400 sm:text-sm">
                  {formatNzDollar(monthSavings)}
                </p>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setWalletTab("amigos");
              changeView("wallet");
            }}
            className="block w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 text-left shadow-sm transition hover:bg-zinc-900"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                  Acertos Amigos
                </h2>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Grupo de {Math.max(members.length, 3)} pessoas ·{" "}
                  {friendsHomeSummary.count > 0 ? "Pendências ativas" : "Tudo em dia"}
                </p>
              </div>
              {friendsHomeSummary.count === 0 && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  Tudo em dia
                </span>
              )}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3">
                <p className="text-[9px] font-bold uppercase tracking-wider text-red-400">
                  A pagar
                </p>
                <p className="mt-1 whitespace-nowrap text-sm font-black tabular-nums text-white">
                  {formatNzDollar(friendsHomeSummary.totalToPay)}
                </p>
                <p className="truncate text-[10px] text-zinc-500">
                  {friendsHomeSummary.topPayName
                    ? `Para ${friendsHomeSummary.topPayName}`
                    : "Ninguém"}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3">
                <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-400">
                  A receber
                </p>
                <p className="mt-1 whitespace-nowrap text-sm font-black tabular-nums text-white">
                  {formatNzDollar(friendsHomeSummary.totalToReceive)}
                </p>
                <p className="truncate text-[10px] text-zinc-500">
                  {friendsHomeSummary.topReceiveName
                    ? `De ${friendsHomeSummary.topReceiveName}`
                    : "Ninguém"}
                </p>
              </div>
            </div>
          </button>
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

      {/* TELA SEMANAS — IGUAL À IMAGEM 2 */}
      {view === "weeks" && (
        <div ref={topRef} className="space-y-4">
          {/* CARD PRINCIPAL TEAL */}
          <section
            className="rounded-[26px] p-4 space-y-4"
            style={{
              background:
                "linear-gradient(180deg, rgba(13, 102, 95, 0.28) 0%, rgba(9, 9, 11, 0.96) 42%, #09090b 100%)",
              border: "1px solid rgba(45, 212, 191, 0.28)",
              boxShadow: "0 0 32px rgba(20, 184, 166, 0.10)",
            }}
          >
            {/* Cabeçalho Semanas + Mês */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <h1 className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-[#2dd4bf]">
                  SEMANAS
                </h1>
                <p className="mt-0.5 text-[11px] font-medium text-zinc-400">
                  {monthLabelNow} · {currentEntry.weeks}/{calendarFridays} registradas
                </p>
              </div>

              <div className="relative">
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="appearance-none rounded-full border border-zinc-700/80 bg-[#0b0b0d] px-3.5 py-1.5 pr-7 text-[11px] font-bold text-white focus:outline-none"
                >
                  {MONTHS.map((m) => (
                    <option key={m} value={m} className="bg-zinc-900 text-zinc-100">
                      {formatMonthLabel(m)}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-zinc-400">
                  ⌄
                </span>
              </div>
            </div>

            {/* Seletor de Semanas */}
            <div
              className="grid gap-2"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, calendarFridays)}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: calendarFridays }).map((_, idx) => {
                const weekNum = idx + 1;
                const isRegistered = weekNum <= (currentEntry.weeks || 0);
                const isSelected = weekNum === selectedWeek;

                return (
                  <button
                    key={weekNum}
                    type="button"
                    onClick={() => setSelectedWeek(weekNum)}
                    className="flex h-[64px] flex-col items-start justify-between rounded-2xl p-2.5 text-left transition"
                    style={
                      isSelected
                        ? {
                            background: "rgba(20, 184, 166, 0.08)",
                            border: "1.5px solid #2dd4bf",
                            boxShadow: "0 0 14px rgba(45, 212, 191, 0.16)",
                          }
                        : isRegistered
                        ? {
                            background: "#121215",
                            border: "1px solid #27272a",
                          }
                        : {
                            background: "#09090b",
                            border: "1px solid #222226",
                          }
                    }
                  >
                    {isRegistered ? (
                      <Check className="h-3.5 w-3.5 text-zinc-400" />
                    ) : (
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{
                          border: isSelected
                            ? "1.5px solid #2dd4bf"
                            : "1px solid #71717a",
                        }}
                      />
                    )}

                    <span
                      className={`text-[11px] font-bold leading-none ${
                        isSelected
                          ? "text-white"
                          : isRegistered
                          ? "text-zinc-200"
                          : "text-zinc-400"
                      }`}
                    >
                      Sem. {weekNum}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Ganhos · Sem. X */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                <span className="text-zinc-400">Ganhos ·</span>
                <span className="text-[#2dd4bf]">Sem. {selectedWeek}</span>
                {isSelectedWeekRegistered && (
                  <span className="ml-auto rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-zinc-400">
                    Registrada
                  </span>
                )}
              </div>

              {/* Salário por hora */}
              <div
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#09090b] px-4 py-3.5"
                style={{ border: "1px solid rgba(45, 212, 191, 0.22)" }}
              >
                <span className="text-[13px] font-semibold text-white">
                  Salário por hora
                </span>
                <div className="flex items-center gap-1.5">
                  <NumberInput
                    value={fixed.hourly_rate}
                    onChange={(v) => saveFixedField("hourly_rate", v)}
                    mode="currency"
                    className="w-20 bg-transparent text-right text-[14px] font-bold tabular-nums text-white focus:outline-none"
                  />
                  <span className="text-xs font-medium text-zinc-400">$</span>
                </div>
              </div>

              {/* Horas por semana */}
              <div
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#09090b] px-4 py-3.5"
                style={{ border: "1px solid rgba(45, 212, 191, 0.22)" }}
              >
                <span className="text-[13px] font-semibold text-white">
                  Horas por semana
                </span>
                <div className="flex items-center gap-1.5">
                  <NumberInput
                    value={fixed.hours_per_week}
                    onChange={(v) => saveFixedField("hours_per_week", v)}
                    mode="integer"
                    className="w-20 bg-transparent text-right text-[14px] font-bold tabular-nums text-white focus:outline-none"
                  />
                  <span className="text-xs font-medium text-zinc-400">h</span>
                </div>
              </div>

              {/* Holiday Pay */}
              <div
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#09090b] px-4 py-3.5"
                style={{ border: "1px solid rgba(45, 212, 191, 0.22)" }}
              >
                <div className="min-w-0 whitespace-nowrap">
                  <span className="text-[13px] font-semibold text-white">
                    Holiday Pay
                  </span>
                  <span className="ml-1 text-[12px] font-semibold text-[#2dd4bf]">
                    +{formatNzd(weeklyBase.holidayPay)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <NumberInput
                    value={Number((fixed.holiday_pay_rate * 100).toFixed(2))}
                    onChange={(v) => saveFixedField("holiday_pay_rate", v / 100)}
                    mode="percent"
                    className="w-20 bg-transparent text-right text-[14px] font-bold tabular-nums text-white focus:outline-none"
                  />
                  <span className="text-xs font-medium text-zinc-400">%</span>
                </div>
              </div>

              {/* Imposto */}
              <div
                className="flex items-center justify-between gap-3 rounded-2xl bg-[#09090b] px-4 py-3.5"
                style={{ border: "1px solid rgba(45, 212, 191, 0.22)" }}
              >
                <div className="min-w-0 whitespace-nowrap">
                  <span className="text-[13px] font-semibold text-white">
                    Imposto
                  </span>
                  <span className="ml-1 text-[12px] font-semibold text-[#f87171]">
                    -{formatNzd(weeklyBase.tax)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <NumberInput
                    value={Number((fixed.tax_rate * 100).toFixed(2))}
                    onChange={(v) => saveFixedField("tax_rate", v / 100)}
                    mode="percent"
                    className="w-20 bg-transparent text-right text-[14px] font-bold tabular-nums text-white focus:outline-none"
                  />
                  <span className="text-xs font-medium text-zinc-400">%</span>
                </div>
              </div>

              {/* Salário bruto */}
              <div className="flex items-center justify-between rounded-2xl border border-zinc-800/80 bg-[#0c0c0e] px-4 py-3.5">
                <span className="text-[13px] font-medium text-zinc-400">
                  Salário bruto
                </span>
                <span className="whitespace-nowrap text-[15px] font-bold tabular-nums text-zinc-100">
                  {formatNzd(weeklyBase.gross)}
                </span>
              </div>

              {/* Salário líquido */}
              <div
                className="flex items-center justify-between rounded-2xl px-4 py-3.5"
                style={{
                  background: "rgba(20, 184, 166, 0.14)",
                  border: "1px solid rgba(45, 212, 191, 0.38)",
                }}
              >
                <span className="text-[13px] font-bold text-[#2dd4bf]">
                  Salário líquido
                </span>
                <span className="whitespace-nowrap text-[16px] font-extrabold tabular-nums text-[#5eead4]">
                  {formatNzd(weeklyBase.net)}
                </span>
              </div>
            </div>
          </section>

          {/* GASTOS DA SEMANA */}
          <section className="rounded-[26px] border border-zinc-800/80 bg-[#101012] p-4 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between pb-1">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-zinc-400">
                GASTOS DA SEMANA
              </span>
              <span className="text-[15px] font-extrabold tabular-nums text-white">
                {formatNzd(weeklyExpenseSum)}
              </span>
            </div>

            {EXPENSE_FIELDS.map((f) => {
              const Icon = f.Icon;
              return (
                <div
                  key={f.key}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-[#0a0a0c] px-4 py-3.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3 text-zinc-200">
                    <Icon className="h-4 w-4 shrink-0 text-zinc-400" />
                    <span className="whitespace-nowrap text-[13px] font-medium">
                      {f.label}
                    </span>
                  </div>
                  <NumberInput
                    value={Number(draft[f.key] || 0)}
                    onChange={(v) => updateDraft(f.key, v)}
                    mode="currency"
                    className="w-20 shrink-0 bg-transparent text-right text-[14px] font-bold tabular-nums text-zinc-200 focus:outline-none"
                  />
                </div>
              );
            })}
          </section>

          {/* RESUMO DO MÊS */}
          <section className="rounded-[26px] border border-zinc-800/80 bg-[#101012] p-4 space-y-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-zinc-400">
                RESUMO DO MÊS · {monthLabelNow}
              </span>
              <span className="rounded-full border border-zinc-700 bg-[#0a0a0c] px-2.5 py-0.5 text-[11px] font-bold text-white">
                {currentEntry.weeks}/{calendarFridays}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-zinc-800/80 bg-[#0a0a0c] p-3">
                <p className="text-[11px] font-medium text-zinc-400">Líquido</p>
                <p className="mt-1 whitespace-nowrap text-[14px] font-extrabold tabular-nums text-[#38bdf8]">
                  {formatNzd(monthNet)}
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-800/80 bg-[#0a0a0c] p-3">
                <p className="text-[11px] font-medium text-zinc-400">Gastos</p>
                <p className="mt-1 whitespace-nowrap text-[14px] font-extrabold tabular-nums text-[#f87171]">
                  {formatNzd(monthExpenses)}
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-800/80 bg-[#0a0a0c] p-3">
                <p className="text-[11px] font-medium text-zinc-400">Economia</p>
                <p className="mt-1 whitespace-nowrap text-[14px] font-extrabold tabular-nums text-[#34d399]">
                  {formatNzd(monthSavings)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                onClick={registerWeek}
                disabled={currentEntry.weeks >= calendarFridays}
                className="flex h-11 items-center justify-center rounded-2xl px-3 text-[13px] font-bold text-[#5eead4] transition disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  background: "rgba(20, 184, 166, 0.16)",
                  border: "1px solid rgba(45, 212, 191, 0.45)",
                }}
              >
                Registrar semana
              </button>
              <button
                onClick={closeMonthAndAdvance}
                disabled={!nextMonth}
                className="flex h-11 items-center justify-center rounded-2xl border border-zinc-800 bg-[#141417] px-3 text-[13px] font-bold text-zinc-100 transition hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Avançar mês
              </button>
            </div>
          </section>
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
          onExchangeRateChange={(v) => saveFixedField("exchange_rate", v)}
          initialTab={walletTab}
        />
      )}

      {/* MODAL DE ENCERRAR MÊS */}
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

      {/* MODAL DE APAGAR MÊS */}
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