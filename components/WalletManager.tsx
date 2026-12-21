"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  Users,
  Plus,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  Landmark,
  HandCoins,
  ArrowRightLeft,
} from "lucide-react";
import type { GroupMember, QuickExpenseItem } from "@/types/budget";

const numberBR = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatBrl = (v: number) => `R$ ${numberBR.format(Number(v) || 0)}`;
const formatNzd = (v: number) => `NZ$ ${numberBR.format(Number(v) || 0)}`;

const DEFAULT_CDI_PCT = 10.65;

type Application = {
  id: string;
  institution: string;
  cdiPercent: number;
  amountBrl: number;
  date: string; // ISO date (YYYY-MM-DD)
};

type FriendItem = {
  expenseId: string;
  description: string;
  category: string;
  amount: number;
  sign: "theyOwe" | "iOwe";
  date: string;
};

type FriendBreakdown = {
  id: string;
  name: string;
  revtag: string | null;
  theyOwe: number;
  iOwe: number;
  net: number;
  items: FriendItem[];
};

function parseNumber(str: string): number {
  const cleaned = str.replace(",", ".").replace(/[^0-9.-]/g, "");
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

function daysSince(dateIso: string): number {
  const d = new Date(dateIso);
  if (Number.isNaN(d.getTime())) return 0;
  const diff = Date.now() - d.getTime();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

type Props = {
  userId: string;
  members: GroupMember[];
  expenses: QuickExpenseItem[];
  exchangeRate: number;
  totalBudgetSavings: number;
  onToast: (text: string, isError?: boolean) => void;
  onRefreshExpenses: () => Promise<void>;
  onExchangeRateChange: (v: number) => void;
  initialTab?: "brasil" | "amigos";
  onGoToSplit?: () => void;
};

export default function WalletManager({
  userId,
  members,
  expenses,
  exchangeRate,
  totalBudgetSavings,
  onToast,
  onRefreshExpenses,
  onExchangeRateChange,
  initialTab = "brasil",
  onGoToSplit,
}: Props) {
  const [tab, setTab] = useState<"brasil" | "amigos">(initialTab);
  const [refreshing, setRefreshing] = useState(false);

  // Brasil
  const [applications, setApplications] = useState<Application[]>([]);
  const [cdiPct, setCdiPct] = useState(DEFAULT_CDI_PCT);

  const [simNzdText, setSimNzdText] = useState("");
  const [simRateText, setSimRateText] = useState(String(exchangeRate || 3.03));

  const [applyValueText, setApplyValueText] = useState("");
  const [applyInstitution, setApplyInstitution] = useState("");
  const [applyCdiText, setApplyCdiText] = useState("102");
  const [applyDateText, setApplyDateText] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  // Amigos
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Sync initialTab prop changes
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Load wallet data
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`whv:wallet_apps:${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setApplications(parsed);
      }
    } catch {}
    try {
      const rawCdi = localStorage.getItem(`whv:cdi_pct:${userId}`);
      if (rawCdi) setCdiPct(Number(rawCdi) || DEFAULT_CDI_PCT);
    } catch {}
  }, [userId]);

  // Persist applications
  useEffect(() => {
    try {
      localStorage.setItem(
        `whv:wallet_apps:${userId}`,
        JSON.stringify(applications)
      );
    } catch {}
  }, [applications, userId]);

  // Persist CDI
  useEffect(() => {
    try {
      localStorage.setItem(`whv:cdi_pct:${userId}`, String(cdiPct));
    } catch {}
  }, [cdiPct, userId]);

  // Sync exchange rate from parent
  useEffect(() => {
    setSimRateText(String(exchangeRate || 3.03));
  }, [exchangeRate]);

  const rateSafe = exchangeRate || 3.03;
  const simRate = parseNumber(simRateText) || rateSafe;
  const simNzd = parseNumber(simNzdText);
  const simReceiveBrl = simNzd * simRate;

  const totalAppliedBrl = useMemo(
    () => applications.reduce((s, a) => s + a.amountBrl, 0),
    [applications]
  );

  const totalCurrentBrl = useMemo(
    () =>
      applications.reduce((s, a) => {
        const annualRate = (cdiPct / 100) * (a.cdiPercent / 100);
        const dailyRate = Math.pow(1 + annualRate, 1 / 365) - 1;
        return s + a.amountBrl * Math.pow(1 + dailyRate, daysSince(a.date));
      }, 0),
    [applications, cdiPct]
  );

  const totalYieldBrl = totalCurrentBrl - totalAppliedBrl;

  function handleSimNzdChange(val: string) {
    const cleaned = val.replace(/[^0-9.,-]/g, "");
    setSimNzdText(cleaned);
    const n = parseNumber(cleaned);
    if (n > 0 && !applyValueText) {
      setApplyValueText((n * simRate).toFixed(2).replace(".", ","));
    }
  }

  function handleSimRateChange(val: string) {
    const cleaned = val.replace(/[^0-9.,-]/g, "");
    setSimRateText(cleaned);
    const r = parseNumber(cleaned);
    if (r > 0) onExchangeRateChange(r);
  }

  function handleUseSimAsApplied() {
    if (simReceiveBrl > 0) {
      setApplyValueText(simReceiveBrl.toFixed(2).replace(".", ","));
    }
  }

  function registerApplication() {
    const amountBrl = parseNumber(applyValueText);
    const institution = applyInstitution.trim();
    const cdiPercent = parseNumber(applyCdiText);
    const date = applyDateText;

    if (!institution) {
      onToast("Informe a instituição", true);
      return;
    }
    if (amountBrl <= 0) {
      onToast("Informe um valor válido", true);
      return;
    }
    if (cdiPercent <= 0) {
      onToast("Informe o percentual do CDI", true);
      return;
    }
    if (!date) {
      onToast("Informe a data", true);
      return;
    }

    const newApp: Application = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      institution,
      cdiPercent,
      amountBrl,
      date,
    };

    setApplications((prev) => [...prev, newApp]);
    setApplyValueText("");
    setApplyInstitution("");
    setApplyCdiText("102");
    onToast(`Aplicação ${institution} registrada`);
  }

  function handleDeleteApplication(id: string) {
    setApplications((prev) => prev.filter((a) => a.id !== id));
    onToast("Aplicação removida");
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefreshExpenses();
    } finally {
      setRefreshing(false);
    }
  }

  function copyText(text: string, key: string) {
    try {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {}
  }

  // Friends breakdown
  const friendsData = useMemo(() => {
    const map: Record<string, FriendBreakdown> = {};

    expenses.forEach((ex) => {
      if (ex.settled) return;
      if (!ex.split_with || ex.split_with.length === 0) return;
      const participants = Array.from(new Set([ex.paid_by, ...ex.split_with]));
      if (participants.length < 2) return;
      const share = Number(ex.amount) / participants.length;

      if (ex.paid_by === userId) {
        participants.forEach((pid) => {
          if (pid === userId) return;
          if (!map[pid]) {
            const m = members.find((mm) => mm.id === pid);
            map[pid] = {
              id: pid,
              name: m ? m.name : "Amigo",
              revtag: m?.revtag ?? null,
              theyOwe: 0,
              iOwe: 0,
              net: 0,
              items: [],
            };
          }
          map[pid].theyOwe += share;
          map[pid].items.push({
            expenseId: ex.id,
            description: ex.description || ex.category,
            category: ex.category,
            amount: share,
            sign: "theyOwe",
            date: ex.expense_date,
          });
        });
      } else if (participants.includes(userId)) {
        const payer = ex.paid_by;
        if (!map[payer]) {
          const m = members.find((mm) => mm.id === payer);
          map[payer] = {
            id: payer,
            name: m ? m.name : "Amigo",
            revtag: m?.revtag ?? null,
            theyOwe: 0,
            iOwe: 0,
            net: 0,
            items: [],
          };
        }
        map[payer].iOwe += share;
        map[payer].items.push({
          expenseId: ex.id,
          description: ex.description || ex.category,
          category: ex.category,
          amount: share,
          sign: "iOwe",
          date: ex.expense_date,
        });
      }
    });

    const list = Object.values(map)
      .map((f) => ({ ...f, net: f.theyOwe - f.iOwe }))
      .filter((f) => Math.abs(f.net) >= 0.01)
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

    let totalToPay = 0;
    let totalToReceive = 0;
    let topPayName = "";
    let topPayAmount = 0;
    let topReceiveName = "";
    let topReceiveAmount = 0;

    list.forEach((f) => {
      if (f.net < 0) {
        const amt = Math.abs(f.net);
        totalToPay += amt;
        if (amt > topPayAmount) {
          topPayAmount = amt;
          topPayName = f.name;
        }
      } else {
        totalToReceive += f.net;
        if (f.net > topReceiveAmount) {
          topReceiveAmount = f.net;
          topReceiveName = f.name;
        }
      }
    });

    return {
      list,
      count: list.length,
      totalToPay,
      totalToReceive,
      topPayName,
      topReceiveName,
    };
  }, [expenses, members, userId]);

  return (
    <div className="space-y-4">
      {/* TABS */}
      <div className="inline-flex w-full rounded-xl border border-zinc-800 bg-zinc-950/70 p-1">
        <button
          type="button"
          onClick={() => setTab("brasil")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
            tab === "brasil"
              ? "bg-zinc-800 text-emerald-300 shadow-sm"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Landmark className="h-3.5 w-3.5" />
          Brasil
        </button>
        <button
          type="button"
          onClick={() => setTab("amigos")}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
            tab === "amigos"
              ? "bg-zinc-800 text-teal-300 shadow-sm"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Amigos
        </button>
      </div>

      {/* ===================== BRASIL ===================== */}
      {tab === "brasil" && (
        <div className="space-y-4">
          {/* RESUMO: 2 cards tintados */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-sky-500/25 bg-sky-950/30 p-3 shadow-sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300/80">
                Recebido em NZD
              </p>
              <p className="mt-1 whitespace-nowrap text-base font-black tabular-nums text-sky-200 sm:text-xl">
                {formatNzd(totalBudgetSavings)}
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[10px] text-sky-200/60">
                Economia do orçamento
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/30 p-3 shadow-sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
                Aplicado no Brasil
              </p>
              <p className="mt-1 whitespace-nowrap text-base font-black tabular-nums text-emerald-200 sm:text-xl">
                {formatBrl(totalAppliedBrl)}
              </p>
              <p className="mt-0.5 whitespace-nowrap text-[10px] text-emerald-200/60">
                ≈ {formatNzd(totalAppliedBrl / rateSafe)}
              </p>
            </div>
          </div>

          {/* SIMULADOR DE CONVERSÃO */}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-teal-300" />
              <h2 className="text-sm font-bold text-white">Simular conversão</h2>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-semibold uppercase text-zinc-500">
                  Você envia (NZ$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={simNzdText}
                  onChange={(e) => handleSimNzdChange(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-right text-sm font-bold tabular-nums text-white placeholder:text-zinc-600 focus:border-teal-500 focus:outline-none"
                  placeholder="0,00"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold uppercase text-zinc-500">
                  Cotação NZD/BRL
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={simRateText}
                  onChange={(e) => handleSimRateChange(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-right text-sm font-bold tabular-nums text-white focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/30 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300/80">
                  Você recebe
                </p>
                <p className="mt-0.5 whitespace-nowrap text-base font-black tabular-nums text-emerald-200">
                  {formatBrl(simReceiveBrl)}
                </p>
              </div>
              {simReceiveBrl > 0 && (
                <button
                  type="button"
                  onClick={handleUseSimAsApplied}
                  className="shrink-0 rounded-lg border border-teal-500/40 bg-teal-500/15 px-2.5 py-1.5 text-[10px] font-bold text-teal-200 transition hover:bg-teal-500/25"
                >
                  Usar como aplicado
                </button>
              )}
            </div>
          </section>

          {/* REGISTRAR APLICAÇÃO */}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-teal-300" />
              <h2 className="text-sm font-bold text-white">Registrar aplicação</h2>
            </div>

            <div className="mt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold uppercase text-zinc-500">
                    Instituição
                  </label>
                  <input
                    type="text"
                    value={applyInstitution}
                    onChange={(e) => setApplyInstitution(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-teal-500 focus:outline-none"
                    placeholder="Nubank, XP, etc."
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold uppercase text-zinc-500">
                    % do CDI
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={applyCdiText}
                    onChange={(e) =>
                      setApplyCdiText(e.target.value.replace(/[^0-9.,-]/g, ""))
                    }
                    className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-right text-sm font-bold tabular-nums text-white focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold uppercase text-zinc-500">
                    Valor aplicado (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={applyValueText}
                    onChange={(e) =>
                      setApplyValueText(e.target.value.replace(/[^0-9.,-]/g, ""))
                    }
                    className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-right text-sm font-bold tabular-nums text-white placeholder:text-zinc-600 focus:border-teal-500 focus:outline-none"
                    placeholder="0,00"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold uppercase text-zinc-500">
                    Data
                  </label>
                  <input
                    type="date"
                    value={applyDateText}
                    onChange={(e) => setApplyDateText(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={registerApplication}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-teal-400/50 bg-teal-500/20 px-3 text-sm font-bold text-teal-200 transition hover:bg-teal-500/30"
              >
                <Plus className="h-4 w-4" />
                Registrar aplicação
              </button>
            </div>
          </section>

          {/* RENDIMENTO NO BRASIL */}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                Rendimento no Brasil
              </h2>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase text-zinc-500">
                  CDI
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={String(cdiPct).replace(".", ",")}
                  onChange={(e) => setCdiPct(parseNumber(e.target.value))}
                  className="w-16 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-right text-xs font-bold tabular-nums text-white focus:border-teal-500 focus:outline-none"
                />
                <span className="text-[10px] text-zinc-500">% a.a.</span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Valor atual
                </p>
                <p className="mt-1 whitespace-nowrap text-sm font-black tabular-nums text-white sm:text-base">
                  {formatBrl(totalCurrentBrl)}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/30 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300/80">
                  Rendimento
                </p>
                <p className="mt-1 whitespace-nowrap text-sm font-black tabular-nums text-emerald-300 sm:text-base">
                  +{formatBrl(totalYieldBrl)}
                </p>
              </div>
            </div>
          </section>

          {/* LISTA DE APLICAÇÕES */}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-emerald-300" />
                <h2 className="text-sm font-bold text-white">
                  Minhas aplicações
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-zinc-400">
                {applications.length}{" "}
                {applications.length === 1 ? "aplicação" : "aplicações"}
              </span>
            </div>

            {applications.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-zinc-800 px-3 py-5 text-center text-xs text-zinc-500">
                Nenhuma aplicação registrada ainda. Adicione acima.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {applications.map((app) => {
                  const days = daysSince(app.date);
                  const annualRate = (cdiPct / 100) * (app.cdiPercent / 100);
                  const dailyRate = Math.pow(1 + annualRate, 1 / 365) - 1;
                  const current =
                    app.amountBrl * Math.pow(1 + dailyRate, days);
                  const yieldVal = current - app.amountBrl;
                  return (
                    <div
                      key={app.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">
                          {app.institution}
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {app.cdiPercent}% CDI · {days}{" "}
                          {days === 1 ? "dia" : "dias"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="whitespace-nowrap text-xs font-bold tabular-nums text-white">
                          {formatBrl(current)}
                        </p>
                        <p className="whitespace-nowrap text-[10px] font-semibold text-emerald-400">
                          +{formatBrl(yieldVal)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteApplication(app.id)}
                        className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-400"
                        aria-label="Remover aplicação"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================== AMIGOS ===================== */}
      {tab === "amigos" && (
        <div className="space-y-4">
          {/* RESUMO */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">Acertos Amigos</h2>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Grupo de {Math.max(members.length, 3)} pessoas ·{" "}
                  {friendsData.count > 0
                    ? "Pendências ativas"
                    : "Tudo em dia"}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
                  aria-label="Atualizar"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                  />
                </button>
                {friendsData.count === 0 && (
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    Tudo em dia
                  </span>
                )}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-red-400">
                  A pagar
                </p>
                <p className="mt-1 whitespace-nowrap text-sm font-black tabular-nums text-white">
                  {formatNzd(friendsData.totalToPay)}
                </p>
                <p className="truncate text-[10px] text-zinc-500">
                  {friendsData.totalToPay === 0
                    ? "Ninguém"
                    : `Para ${friendsData.topPayName || "Amigo"}`}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  A receber
                </p>
                <p className="mt-1 whitespace-nowrap text-sm font-black tabular-nums text-white">
                  {formatNzd(friendsData.totalToReceive)}
                </p>
                <p className="truncate text-[10px] text-zinc-500">
                  {friendsData.totalToReceive === 0
                    ? "Ninguém"
                    : `De ${friendsData.topReceiveName || "Amigo"}`}
                </p>
              </div>
            </div>
          </div>

          {/* LISTA / EMPTY STATE */}
          {friendsData.list.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-6 text-center">
              <div className="flex justify-center">
                <HandCoins className="h-10 w-10 text-zinc-600" />
              </div>
              <p className="mt-3 text-sm font-semibold text-zinc-300">
                Nenhum gasto dividido pendente
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Quando você dividir um gasto com amigos, ele aparece aqui.
              </p>
              {onGoToSplit && (
                <button
                  type="button"
                  onClick={onGoToSplit}
                  className="mx-auto mt-4 flex h-10 items-center justify-center gap-1.5 rounded-xl border border-teal-400/50 bg-teal-500/20 px-4 text-xs font-bold text-teal-200 transition hover:bg-teal-500/30"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Dividir um gasto agora
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {friendsData.list.map((f) => {
                const owes = f.net > 0;
                const absNet = Math.abs(f.net);
                const copyKey = `rev-${f.id}`;
                return (
                  <div
                    key={f.id}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white">
                          {f.name}
                        </p>
                        <p
                          className={`mt-0.5 text-xs font-semibold ${
                            owes ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {owes
                            ? `Deve ${formatNzd(absNet)} a você`
                            : `Você deve ${formatNzd(absNet)}`}
                        </p>
                      </div>
                      {f.revtag && (
                        <button
                          type="button"
                          onClick={() => copyText(f.revtag as string, copyKey)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-[10px] font-mono text-zinc-300 transition hover:bg-zinc-800"
                          title="Copiar Revtag"
                        >
                          {copiedKey === copyKey ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {f.revtag}
                        </button>
                      )}
                    </div>

                    {/* Itens */}
                    <div className="mt-3 space-y-1.5 rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3 py-2">
                      {f.items.slice(0, 4).map((it, idx) => (
                        <div
                          key={`${it.expenseId}-${idx}`}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="truncate text-zinc-400">
                            <span
                              className={`mr-1 font-bold ${
                                it.sign === "theyOwe"
                                  ? "text-emerald-400"
                                  : "text-red-400"
                              }`}
                            >
                              {it.sign === "theyOwe" ? "+" : "-"}
                            </span>
                            {it.description}
                          </span>
                          <span className="whitespace-nowrap font-semibold tabular-nums text-zinc-300">
                            {formatNzd(it.amount)}
                          </span>
                        </div>
                      ))}
                      {f.items.length > 4 && (
                        <p className="text-[10px] text-zinc-500">
                          +{f.items.length - 4} outros itens
                        </p>
                      )}
                    </div>

                    {/* Ação */}
                    <div className="mt-3 flex gap-2">
                      {f.revtag ? (
                        <button
                          type="button"
                          onClick={() =>
                            copyText(`${f.revtag} ${absNet.toFixed(2)}`, copyKey)
                          }
                          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal-400/50 bg-teal-500/20 px-3 text-xs font-bold text-teal-200 transition hover:bg-teal-500/30"
                        >
                          {copiedKey === copyKey ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {owes
                            ? `Cobrar via Revolut (${formatNzd(absNet)})`
                            : `Pagar via Revolut (${formatNzd(absNet)})`}
                        </button>
                      ) : (
                        <span className="flex-1 text-center text-[10px] text-zinc-500">
                          Sem revtag cadastrado
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}