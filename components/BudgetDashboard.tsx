"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Shield, LogOut, Users, CreditCard, FilePlus2, User, Download, Upload, FileText, X, Sun, Moon, BellRing } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  computeRows,
  computeWeeklyBase,
  formatMonthLabel,
  MONTHS,
  paydaysInMonth,
} from "@/lib/calc";
import { isDebtSettled } from "@/lib/debts";
import { syncWrite } from "@/lib/sync";
import { parseNumber } from "@/lib/number";
import { DEFAULT_FIXED } from "@/lib/defaults";
import { useBudgetData } from "@/lib/useBudgetData";
import { cleanFullName, cleanRevTag, fallbackNameFromEmail, memberDisplayName } from "@/lib/members";
import { buildBackupJson, downloadTextFile, parseBackupJson, quickExpensesCsv } from "@/lib/export";
import { todayIsoLocal } from "@/lib/date";
import type {
  FixedData,
  GroupMember,
  MonthEntry,
  QuickCategoryKey,
  QuickExpenseItem,
} from "@/types/budget";
import BottomToolbar, { type AppView } from "@/components/BottomToolbar";
import QuickExpenseLogger from "@/components/QuickExpenseLogger";
import ChartsAndSummary from "@/components/ChartsAndSummary";
import WalletManager from "@/components/WalletManager";
import BrandLogo from "@/components/BrandLogo";
import WeeksPanel, { EXPENSE_FIELDS, type ExpenseDraft } from "@/components/WeeksPanel";

const EMPTY_DRAFT: ExpenseDraft = {
  fuel: 0,
  camping: 0,
  food: 0,
  internet: 0,
  leisure: 0,
  contingencies: 0,
};

type WeekLogItem = {
  week: number;
  hourly_rate: number;
  hours_per_week: number;
  holiday_pay_rate: number;
  tax_rate: number;
  gross: number;
  holidayPay: number;
  tax: number;
  net: number;
  expenses: number;
  savings: number;
  fuel: number;
  camping: number;
  food: number;
  internet: number;
  leisure: number;
  contingencies: number;
};

const numberBR = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatNzDollar = (v: number) => `NZ$ ${numberBR.format(Number(v) || 0)}`;
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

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

  const [view, setView] = useState<AppView>("home");
  const [walletTab, setWalletTab] = useState<"brasil" | "amigos">("brasil");
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [autoApplyPending, setAutoApplyPending] = useState(false);
  const [pendingQuickCount, setPendingQuickCount] = useState(0);
  const [openSplitFromHome, setOpenSplitFromHome] = useState(false);
  const [lastWeekTotals, setLastWeekTotals] = useState<Record<QuickCategoryKey, number>>({
    fuel: 0, camping: 0, food: 0, internet: 0, leisure: 0, contingencies: 0,
  });
  const [goalBrlText, setGoalBrlText] = useState("100000");

  const [selectedMonth, setSelectedMonth] = useState<string>("2027-09");
  const [draft, setDraft] = useState<ExpenseDraft>(EMPTY_DRAFT);
  const [weekLog, setWeekLog] = useState<WeekLogItem[]>([]);
  const [savingMsg, setSavingMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [deleteTargetMonth, setDeleteTargetMonth] = useState<string | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalInputText, setGoalInputText] = useState("");
  const [profileName, setProfileName] = useState(displayName);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileNameInput, setProfileNameInput] = useState("");
  const [profileRevTagInput, setProfileRevTagInput] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setProfileName(displayName);
  }, [displayName]);

  function showMsg(text: string, isError = false) {
    setSavingMsg({ text, isError });
    setTimeout(() => setSavingMsg(null), 3200);
  }

  const {
    fixed,
    entries,
    setEntries,
    loading,
    loadError,
    retry,
    persistFixed,
    persistEntry,
    saveSnapshotLocal,
  } = useBudgetData(userId, showMsg);

  const [weekEarnings, setWeekEarnings] = useState({
    hourly_rate: DEFAULT_FIXED.hourly_rate,
    hours_per_week: DEFAULT_FIXED.hours_per_week,
    holiday_pay_rate: DEFAULT_FIXED.holiday_pay_rate,
    tax_rate: DEFAULT_FIXED.tax_rate,
  });

  const [members, setMembers] = useState<GroupMember[]>([]);
  const [quickExpenses, setQuickExpenses] = useState<QuickExpenseItem[]>([]);

  useEffect(() => {
    const savedGoal = localStorage.getItem(`whv:home_goal_brl:${userId}`);
    if (savedGoal) setGoalBrlText(savedGoal);
  }, [userId]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`whv:weekLog:${userId}:${selectedMonth}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        setWeekLog(Array.isArray(parsed) ? parsed : []);
      } else {
        setWeekLog([]);
      }
    } catch {
      setWeekLog([]);
    }
  }, [userId, selectedMonth]);

  useEffect(() => {
    setWeekEarnings({
      hourly_rate: fixed.hourly_rate,
      hours_per_week: fixed.hours_per_week,
      holiday_pay_rate: fixed.holiday_pay_rate,
      tax_rate: fixed.tax_rate,
    });
  }, [
    selectedMonth,
    fixed.hourly_rate,
    fixed.hours_per_week,
    fixed.holiday_pay_rate,
    fixed.tax_rate,
  ]);

  function openGoalModal() {
    setGoalInputText(goalBrlText || "100000");
    setGoalModalOpen(true);
  }

  function saveGoalBrl() {
    const val = parseNumber(goalInputText);
    if (val <= 0) return;
    const str = String(Math.round(val));
    setGoalBrlText(str);
    try {
      localStorage.setItem(`whv:home_goal_brl:${userId}`, str);
    } catch {}
    setGoalModalOpen(false);
  }

  async function refreshQuickExpenses() {
    try {
      const { data, error } = await supabase.from("quick_expenses").select("*");
      if (data && !error) {
        const mapped = data.map((r) => ({
          id: String(r.id),
          user_id: String(r.user_id),
          category: r.category,
          description: String(r.description ?? ""),
          amount: Number(r.amount ?? 0),
          paid_by: String(r.paid_by ?? r.user_id),
          split_with: Array.isArray(r.split_with) ? r.split_with.map(String) : [],
          expense_date: String(r.expense_date ?? ""),
          settled: Boolean(r.settled),
          settled_with: Array.isArray(r.settled_with) ? r.settled_with.map(String) : [],
          created_at: String(r.created_at ?? ""),
        }));
        setQuickExpenses(mapped);
        try {
          localStorage.setItem(`whv:quick_cache:${userId}`, JSON.stringify(mapped));
        } catch {}
      }
    } catch {}
  }

  useEffect(() => {
    async function loadMembersAndExpenses() {
      try {
        const [{ data: profs, error: profsError }, { data: qExp, error: qExpError }] =
          await Promise.all([
            supabase.from("profiles").select("id, email, full_name, revtag"),
            supabase.from("quick_expenses").select("*").order("created_at", { ascending: false }),
          ]);

        if (profs && !profsError) {
          const mappedMembers = profs.map((p) => ({
            id: String(p.id),
            name:
              (p.full_name && String(p.full_name).trim()) ||
              fallbackNameFromEmail(p.email as string | null | undefined),
            email: String(p.email ?? ""),
            revtag: p.revtag ? String(p.revtag) : null,
          }));
          setMembers(mappedMembers);
          try {
            localStorage.setItem(`whv:members_cache:${userId}`, JSON.stringify(mappedMembers));
          } catch {}
        }

        if (qExp && !qExpError) {
          const mappedExpenses = qExp.map((r) => ({
            id: String(r.id),
            user_id: String(r.user_id),
            category: r.category,
            description: String(r.description ?? ""),
            amount: Number(r.amount ?? 0),
            paid_by: String(r.paid_by ?? r.user_id),
            split_with: Array.isArray(r.split_with) ? r.split_with.map(String) : [],
            expense_date: String(r.expense_date ?? ""),
            settled: Boolean(r.settled),
            settled_with: Array.isArray(r.settled_with) ? r.settled_with.map(String) : [],
            created_at: String(r.created_at ?? ""),
          }));
          setQuickExpenses(mappedExpenses);
          try {
            localStorage.setItem(`whv:quick_cache:${userId}`, JSON.stringify(mappedExpenses));
          } catch {}
        }

        // Sem internet: usa a última cópia salva no aparelho.
        if ((profsError || !profs) && (qExpError || !qExp)) {
          try {
            const cachedMembers = localStorage.getItem(`whv:members_cache:${userId}`);
            if (cachedMembers) setMembers(JSON.parse(cachedMembers));
            const cachedQuick = localStorage.getItem(`whv:quick_cache:${userId}`);
            if (cachedQuick) setQuickExpenses(JSON.parse(cachedQuick));
          } catch {}
        }
      } catch {}
    }
    loadMembersAndExpenses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Gastos anotados em tempo real (outro aparelho).
  useEffect(() => {
    const channel = supabase
      .channel(`whv-expenses-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "quick_expenses" },
        () => void refreshQuickExpenses(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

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

  const rows = useMemo(() => computeRows(fixed, MONTHS, entries), [fixed, entries]);

  const weekBase = useMemo(
    () => computeWeeklyBase({ ...fixed, ...weekEarnings }),
    [fixed, weekEarnings]
  );

  // Aviso quando os gastos anotados da semana chegam perto do orçamento.
  useEffect(() => {
    const weeklyBudget = weekBase.net;
    if (!(weeklyBudget > 0)) return;
    let total = 0;
    try {
      const raw = localStorage.getItem(`whv:quick:${userId}`);
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) {
        for (const it of list) {
          if (it?.week_processed) continue;
          const amount = Number(it?.amount ?? 0);
          const split = Array.isArray(it?.split_with) ? it.split_with : [];
          const parts = Array.from(new Set([it?.paid_by ?? userId, ...split]));
          total += split.length > 0 ? (parts.includes(userId) ? amount / parts.length : 0) : amount;
        }
      }
    } catch {
      total = 0;
    }
    if (total <= 0) return;
    const ratio = total / weeklyBudget;
    const level = ratio >= 1 ? 100 : ratio >= 0.8 ? 80 : 0;
    if (level === 0) return;

    const today = todayIsoLocal();
    const key = `whv:budget_alert:${userId}`;
    try {
      const rawPrev = localStorage.getItem(key);
      const prev = rawPrev ? JSON.parse(rawPrev) : null;
      const sameDay = prev?.day === today && Number(prev?.level) >= level;
      if (sameDay) return;
      localStorage.setItem(key, JSON.stringify({ day: today, level }));
      const msg =
        level >= 100
          ? `Limite da semana atingido: ${formatNzDollar(total)} de ${formatNzDollar(weeklyBudget)}.`
          : `Você já usou ${Math.round(ratio * 100)}% do orçamento da semana (${formatNzDollar(total)} de ${formatNzDollar(weeklyBudget)}).`;
      showMsg(msg, level >= 100);
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("WHV Finance", { body: msg });
        }
      } catch {}
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickExpenses, pendingQuickCount, weekBase.net, userId]);

  const currentEntry: MonthEntry = entries[selectedMonth] ?? {
    month: selectedMonth, weeks: 0, fuel: 0, camping: 0, food: 0, internet: 0, leisure: 0, contingencies: 0,
  };

  const selectedRow = rows.find((r) => r.month === selectedMonth);
  const selectedIdx = MONTHS.indexOf(selectedMonth);
  const nextMonth = selectedIdx >= 0 && selectedIdx < MONTHS.length - 1 ? MONTHS[selectedIdx + 1] : null;

  const [ySel, mSel] = selectedMonth.split("-").map(Number);
  const calendarFridays = paydaysInMonth(ySel, mSel - 1, Number(fixed.payday_weekday));

  const registeredWeeks = currentEntry.weeks || 0;
  const isMonthComplete = registeredWeeks >= calendarFridays;
  const activeWeek = Math.min(calendarFridays, registeredWeeks + 1);

  const weeklyExpenseSum = EXPENSE_FIELDS.reduce((sum, f) => sum + Number(draft[f.key] || 0), 0);
  const weeklyNet = weekBase.net;
  const weeklySavings = weeklyNet - weeklyExpenseSum;

  function changeView(nextView: AppView) {
    if (nextView === "logger") setAutoApplyPending(false);
    setView(nextView);
    if (nextView === "home" || nextView === "wallet") {
      refreshQuickExpenses();
    }
  }

  async function saveFixedField(field: keyof FixedData, value: number) {
    const next = { ...fixed, [field]: value };
    await persistFixed(next);
  }

  function openProfileModal() {
    const me = members.find((m) => m.id === userId);
    setProfileNameInput(me ? me.name : profileName);
    setProfileRevTagInput(me?.revtag ?? "");
    setProfileModalOpen(true);
    setMenuOpen(false);
  }

  async function saveProfile() {
    if (savingProfile) return;
    setSavingProfile(true);
    const fullName = cleanFullName(profileNameInput);
    const revtag = cleanRevTag(profileRevTagInput);

    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName || null, revtag: revtag || null })
      .eq("id", userId);

    setSavingProfile(false);
    if (error) {
      showMsg(`Erro ao salvar perfil: ${error.message}`, true);
      return;
    }

    setMembers((prev) =>
      prev.map((m) =>
        m.id === userId
          ? {
              ...m,
              name: fullName || fallbackNameFromEmail(m.email),
              revtag: revtag || null,
            }
          : m
      )
    );
    if (fullName) setProfileName(fullName);
    setProfileModalOpen(false);
    showMsg("Perfil atualizado");
  }

  function exportBackupJson() {
    setMenuOpen(false);
    try {
      const content = buildBackupJson(userId, fixed, entries, quickExpenses);
      downloadTextFile(`whv-backup-${todayIsoLocal()}.json`, content, "application/json");
      showMsg("Backup JSON baixado");
    } catch {
      showMsg("Não foi possível gerar o backup", true);
    }
  }

  function exportExpensesCsv() {
    setMenuOpen(false);
    try {
      const content = quickExpensesCsv(quickExpenses, members);
      downloadTextFile(`whv-gastos-${todayIsoLocal()}.csv`, content, "text/csv");
      showMsg("Planilha CSV baixada");
    } catch {
      showMsg("Não foi possível gerar a planilha", true);
    }
  }

  async function handleImportBackupFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || importing) return;
    let parsed: ReturnType<typeof parseBackupJson>;
    try {
      parsed = parseBackupJson(await file.text());
    } catch (err) {
      showMsg(err instanceof Error ? err.message : "Backup inválido", true);
      return;
    }
    if (parsed.entries.length === 0 && parsed.quickExpenses.length === 0) {
      showMsg("Backup vazio: nada para importar.", true);
      return;
    }
    const ok = window.confirm(
      `Importar backup?\n${parsed.entries.length} meses e ${parsed.quickExpenses.length} gastos.\nOs meses com o mesmo nome serão substituídos.`
    );
    if (!ok) return;

    setImporting(true);
    try {
      await persistFixed(parsed.fixed);

      for (const entry of parsed.entries) {
        setEntries((prev) => ({ ...prev, [entry.month]: entry }));
        saveSnapshotLocal(entry.month, entry);
        await persistEntry(entry, "Backup importado");
      }

      for (const ex of parsed.quickExpenses) {
        await syncWrite(supabase, userId, {
          kind: "upsert",
          table: "quick_expenses",
          payload: {
            id: ex.id,
            user_id: userId,
            category: ex.category,
            description: ex.description,
            amount: ex.amount,
            paid_by: ex.paid_by || userId,
            split_with: ex.split_with,
            expense_date: ex.expense_date || todayIsoLocal(),
            settled: ex.settled,
            settled_with: ex.settled_with ?? [],
            week_processed: false,
            created_at: ex.created_at || new Date().toISOString(),
          },
          onConflict: "id",
        });
      }

      await refreshQuickExpenses();
      showMsg(
        `Backup importado: ${parsed.entries.length} meses e ${parsed.quickExpenses.length} gastos`
      );
    } catch {
      showMsg("Não foi possível importar o backup", true);
    } finally {
      setImporting(false);
    }
  }

  function triggerImportBackup() {
    setMenuOpen(false);
    if (importing) return;
    importInputRef.current?.click();
  }

  function updateDraft(field: keyof ExpenseDraft, value: number) {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  function updateWeekEarning(
    field: "hourly_rate" | "hours_per_week" | "holiday_pay_rate" | "tax_rate",
    value: number
  ) {
    setWeekEarnings((prev) => ({ ...prev, [field]: value }));
  }

  async function registerWeek() {
    if (registeredWeeks >= calendarFridays) {
      showMsg("Todas as semanas deste mês já foram fechadas");
      return;
    }

    const nextWeeks = registeredWeeks + 1;
    const baseGross = currentEntry.acc_gross !== undefined ? currentEntry.acc_gross : weekBase.gross * registeredWeeks;
    const baseHoliday = currentEntry.acc_holiday_pay !== undefined ? currentEntry.acc_holiday_pay : weekBase.holidayPay * registeredWeeks;
    const baseTax = currentEntry.acc_tax !== undefined ? currentEntry.acc_tax : weekBase.tax * registeredWeeks;
    const baseNet = currentEntry.acc_net !== undefined ? currentEntry.acc_net : weekBase.net * registeredWeeks;

    const updated: MonthEntry = {
      ...currentEntry,
      weeks: nextWeeks,
      acc_gross: baseGross + weekBase.gross,
      acc_holiday_pay: baseHoliday + weekBase.holidayPay,
      acc_tax: baseTax + weekBase.tax,
      acc_net: baseNet + weekBase.net,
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

    const weekItem: WeekLogItem = {
      week: nextWeeks,
      hourly_rate: weekEarnings.hourly_rate,
      hours_per_week: weekEarnings.hours_per_week,
      holiday_pay_rate: weekEarnings.holiday_pay_rate,
      tax_rate: weekEarnings.tax_rate,
      gross: weekBase.gross,
      holidayPay: weekBase.holidayPay,
      tax: weekBase.tax,
      net: weekBase.net,
      expenses: weeklyExpenseSum,
      savings: weeklySavings,
      ...savedTotals,
    };
    const newLog = [...weekLog.filter((w) => w.week !== nextWeeks), weekItem].sort(
      (a, b) => a.week - b.week
    );
    setWeekLog(newLog);
    try {
      localStorage.setItem(`whv:weekLog:${userId}:${selectedMonth}`, JSON.stringify(newLog));
    } catch {}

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
    await persistEntry(updated, `${formatMonthLabel(selectedMonth)}: semana ${nextWeeks} lançada`);
    await persistFixed({ ...fixed, ...weekEarnings });

    if (nextWeeks >= calendarFridays) setShowCloseModal(true);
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
    setWeekLog([]);
    try {
      localStorage.removeItem(`whv:weekLog:${userId}:${month}`);
    } catch {}

    const res = await syncWrite(supabase, userId, {
      kind: "upsert",
      table: "monthly_entries",
      payload: {
        month, weeks: 0,
        acc_gross: null, acc_holiday_pay: null, acc_tax: null, acc_net: null,
        fuel: 0, camping: 0, food: 0, internet: 0, leisure: 0, contingencies: 0,
        user_id: userId,
      },
      fallbackPayload: {
        month, weeks: 0, fuel: 0, camping: 0, food: 0,
        internet: 0, leisure: 0, contingencies: 0, user_id: userId,
      },
      onConflict: "user_id,month",
    });
    setDeleteTargetMonth(null);
    if (!res.ok) showMsg(`Erro ao zerar: ${res.error}`, true);
    else if (res.queued) showMsg(`${formatMonthLabel(month)} zerado (sem internet, será sincronizado)`);
    else showMsg(`${formatMonthLabel(month)} zerado com sucesso`);
  }

  function handleBringPendingQuick() {
    changeView("logger");
    setAutoApplyPending(true);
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
    setAutoApplyPending(false);
    setView("weeks");
    window.scrollTo({ top: 0, behavior: "smooth" });
    showMsg(`${count} ${count === 1 ? "gasto enviado" : "gastos enviados"} para Gastos da Semana de ${formatMonthLabel(selectedMonth)}!`);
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
          if (isDebtSettled(ex, pid)) return;
          if (!map[pid]) map[pid] = { theyOwe: 0, iOwe: 0 };
          map[pid].theyOwe += share;
        });
      } else if (participants.includes(userId)) {
        if (isDebtSettled(ex, userId)) return;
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
      const name = member ? memberDisplayName(member) : "Amigo";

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
          <BrandLogo animate={false} large showSubtitle={false} />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 text-center shadow-2xl">
          <p className="text-sm font-bold text-zinc-100">Não foi possível carregar seus dados.</p>
          <p className="mt-1.5 text-xs text-zinc-400">
            Verifique sua conexão com a internet e tente de novo.
          </p>
          <button
            type="button"
            onClick={retry}
            className="mt-4 w-full rounded-xl border border-teal-500/40 bg-teal-500/15 py-2.5 text-xs font-bold text-teal-200 transition hover:bg-teal-500/25"
          >
            Tentar de novo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative space-y-5 pb-44">
      <header className="whv-header-enter relative z-[60] flex items-center justify-between gap-3 border-b border-zinc-900 pb-4">
        <BrandLogo animate showSubtitle />

        <div className="relative z-[70]">
          <button
            type="button"
            onClick={() => setMenuOpen((p) => !p)}
            className="rounded-xl border border-zinc-800 bg-zinc-900/80 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-zinc-800"
          >
            Olá, {profileName}
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-[80]" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-full z-[100] mt-2 w-56 overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 p-1.5 shadow-2xl">
                <div className="border-b border-zinc-800 px-3 py-2">
                  <p className="text-xs font-bold text-zinc-100">Olá, {profileName}</p>
                  <p className="text-[11px] text-zinc-500">Conta WHV Finance</p>
                </div>

                {isAdmin && (
                  <Link
                    href="/protected/admin"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-teal-400 transition hover:bg-teal-500/10"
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
                      <Moon className="h-4 w-4 text-sky-400" />
                      Modo escuro
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={openProfileModal}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
                >
                  <User className="h-4 w-4 text-teal-400" />
                  Meu perfil
                </button>

                <button
                  type="button"
                  onClick={exportBackupJson}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
                >
                  <Download className="h-4 w-4 text-teal-400" />
                  Backup completo (JSON)
                </button>

                <button
                  type="button"
                  onClick={triggerImportBackup}
                  disabled={importing}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-60"
                >
                  <Upload className="h-4 w-4 text-teal-400" />
                  {importing ? "Importando..." : "Importar backup (JSON)"}
                </button>

                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handleImportBackupFile}
                />

                <button
                  type="button"
                  onClick={exportExpensesCsv}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
                >
                  <FileText className="h-4 w-4 text-teal-400" />
                  Gastos e amigos (CSV)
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

      {view === "home" && (
        <div className="space-y-4">
          <section className="whv-luxury-card flex min-h-[280px] flex-col justify-between rounded-3xl border border-zinc-700/50 p-6 shadow-2xl sm:min-h-[320px] sm:p-8">
            <div className="whv-fx-dust" aria-hidden="true">
              {Array.from({ length: 16 }).map((_, i) => (
                <span
                  key={i}
                  style={
                    {
                      left: `${(i * 37 + 9) % 96}%`,
                      "--dust-size": `${2 + (i % 3)}px`,
                      "--dust-dur": `${9 + (i % 5) * 2.2}s`,
                      "--dust-delay": `${-(i * 1.7)}s`,
                      "--dust-drift": `${i % 2 === 0 ? 14 + (i % 4) * 6 : -(12 + (i % 4) * 5)}px`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>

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
                  onClick={openGoalModal}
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
                {monthLabelNow} · {registeredWeeks}/{calendarFridays} semanas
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
                <span className="rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-bold text-teal-300">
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
          autoApplyPending={autoApplyPending}
        />
      )}

      {view === "weeks" && (
        <WeeksPanel
          selectedMonth={selectedMonth}
          onSelectMonth={setSelectedMonth}
          monthLabelNow={monthLabelNow}
          activeWeek={activeWeek}
          calendarFridays={calendarFridays}
          registeredWeeks={registeredWeeks}
          isMonthComplete={isMonthComplete}
          nextMonth={nextMonth}
          weekEarnings={weekEarnings}
          updateWeekEarning={updateWeekEarning}
          weekBase={weekBase}
          weeklyNet={weeklyNet}
          weeklyExpenseSum={weeklyExpenseSum}
          weeklySavings={weeklySavings}
          pendingQuickCount={pendingQuickCount}
          onBringPending={handleBringPendingQuick}
          draft={draft}
          updateDraft={updateDraft}
          registerWeek={registerWeek}
          closeMonthAndAdvance={closeMonthAndAdvance}
          monthNet={monthNet}
          monthExpenses={monthExpenses}
          monthSavings={monthSavings}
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

      {showCloseModal && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-teal-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-teal-300">
                  Fechamento de mês
                </span>
                <h3 className="mt-2 text-lg font-bold text-zinc-100">
                  Encerrar {formatMonthLabel(selectedMonth)}?
                </h3>
              </div>
              <button
                onClick={() => setShowCloseModal(false)}
                className="rounded-xl p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              Você já registrou <strong>{registeredWeeks} semanas</strong> em{" "}
              {formatMonthLabel(selectedMonth)} ({calendarFridays} sextas no mês).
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

      {profileModalOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
                  Meu perfil
                </span>
                <h3 className="mt-2 text-lg font-bold text-zinc-100">Nome e Revolut</h3>
              </div>
              <button
                onClick={() => setProfileModalOpen(false)}
                className="rounded-xl p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveProfile();
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label htmlFor="profile-name" className="mb-1 block text-[11px] text-zinc-400">
                  Seu nome
                </label>
                <input
                  id="profile-name"
                  type="text"
                  autoFocus
                  placeholder="Como os amigos veem você"
                  value={profileNameInput}
                  onChange={(e) => setProfileNameInput(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="profile-revtag" className="mb-1 block text-[11px] text-zinc-400">
                  Revolut RevTag
                </label>
                <input
                  id="profile-revtag"
                  type="text"
                  placeholder="@seunome"
                  value={profileRevTagInput}
                  onChange={(e) => setProfileRevTagInput(e.target.value.replace(/\s/g, ""))}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-teal-500 focus:outline-none"
                />
                <p className="mt-1 text-[10px] text-zinc-500">
                  Aparece em Amigos para os outros te pagarem no Revolut.
                </p>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  className="flex h-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="flex h-10 items-center justify-center rounded-xl border border-teal-500/40 bg-teal-950/60 px-3 text-xs font-semibold text-teal-200 transition hover:bg-teal-900/60 disabled:opacity-60"
                >
                  {savingProfile ? "Salvando..." : "Salvar perfil"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {goalModalOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-zinc-800 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
                  Meta de economia
                </span>
                <h3 className="mt-2 text-lg font-bold text-zinc-100">Definir meta em reais</h3>
              </div>
              <button
                onClick={() => setGoalModalOpen(false)}
                className="rounded-xl p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveGoalBrl();
              }}
              className="mt-4"
            >
              <label className="mb-1 block text-[11px] text-zinc-400">Valor da meta (R$)</label>
              <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-zinc-400">R$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  value={goalInputText}
                  onChange={(e) => setGoalInputText(e.target.value.replace(/[^0-9.,-]/g, ""))}
                  onFocus={(e) => e.target.select()}
                  className="w-full bg-transparent text-right text-base font-bold tabular-nums text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setGoalModalOpen(false)}
                  className="flex h-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex h-10 items-center justify-center rounded-xl border border-teal-500/40 bg-teal-950/60 px-3 text-xs font-semibold text-teal-200 transition hover:bg-teal-900/60"
                >
                  Salvar meta
                </button>
              </div>
            </form>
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
                className="rounded-xl p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-300">
              Apagar todas as semanas e gastos de{" "}
              <strong>{formatMonthLabel(deleteTargetMonth)}</strong>?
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