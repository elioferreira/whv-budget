"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Users,
  TrendingUp,
  Plus,
  Trash2,
  Landmark,
  Copy,
  Check,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { GroupMember, QuickExpenseItem } from "@/types/budget";

type CdbInvestment = {
  id: string;
  institution: string;
  cdiPercent: number;
  investedBrl: number;
  startDate: string;
  createdAt: string;
};

const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const formatBrl = (v: number) => brlFmt.format(Number(v) || 0);
const numberBR = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatNzd = (v: number) => `$${numberBR.format(Number(v) || 0)}`;
const formatNzDollar = (v: number) => `NZ$ ${numberBR.format(Number(v) || 0)}`;

function parseNumber(str: string): number {
  const cleaned = str.replace(",", ".").replace(/[^0-9.-]/g, "");
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

function daysBetween(startDate: string): number {
  const start = new Date(startDate + "T00:00:00");
  const now = new Date();
  const diff = Math.floor((now.getTime() - start.getTime()) / 86400000);
  return Math.max(0, diff);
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
}: Props) {
  const supabase = createClient();

  const [revTags, setRevTags] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [investments, setInvestments] = useState<CdbInvestment[]>([]);
  const [cdiAnnualText, setCdiAnnualText] = useState("13.65");
  const [institution, setInstitution] = useState("");
  const [cdiPercent, setCdiPercent] = useState("102");
  const [investedText, setInvestedText] = useState("");
  const [rateText, setRateText] = useState(() => String(exchangeRate || 3.9));

  const cdbStorageKey = `whv:cdb_investments:${userId}`;
  const cdiStorageKey = "whv:cdi_annual";
  const revTagsStorageKey = "whv:revtags";

  useEffect(() => {
    let savedTags: Record<string, string> = {};
    try {
      const raw = localStorage.getItem(revTagsStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") savedTags = parsed;
      }
    } catch {}

    setRevTags((prev) => {
      const next: Record<string, string> = { ...savedTags, ...prev };
      members.forEach((m) => {
        if (m.revtag && !next[m.id]) next[m.id] = m.revtag;
      });
      return next;
    });
  }, [members]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(cdbStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setInvestments(parsed);
      }
      const savedCdi = localStorage.getItem(cdiStorageKey);
      if (savedCdi) setCdiAnnualText(savedCdi);
    } catch {}
  }, [cdbStorageKey]);

  useEffect(() => {
    setRateText(String(exchangeRate || 3.9));
  }, [exchangeRate]);

  function saveInvestments(next: CdbInvestment[]) {
    setInvestments(next);
    try {
      localStorage.setItem(cdbStorageKey, JSON.stringify(next));
    } catch {}
  }

  function handleCdiAnnualChange(val: string) {
    const cleaned = val.replace(/[^0-9.,]/g, "");
    setCdiAnnualText(cleaned);
    try {
      localStorage.setItem(cdiStorageKey, cleaned);
    } catch {}
  }

  function handleRateChange(val: string) {
    const cleaned = val.replace(/[^0-9.,]/g, "");
    setRateText(cleaned);
    const num = parseNumber(cleaned);
    if (num > 0) onExchangeRateChange(num);
  }

  function handleAddCdb() {
    if (!institution.trim()) {
      onToast("Informe o nome da instituição.", true);
      return;
    }
    const invested = parseNumber(investedText);
    const pct = Math.min(120, Math.max(100, parseNumber(cdiPercent)));
    if (invested <= 0) {
      onToast("Informe um valor investido maior que zero.", true);
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const newItem: CdbInvestment = {
      id: crypto.randomUUID(),
      institution: institution.trim(),
      cdiPercent: pct,
      investedBrl: invested,
      startDate: today,
      createdAt: new Date().toISOString(),
    };

    saveInvestments([newItem, ...investments]);
    setInstitution("");
    setInvestedText("");
    onToast("CDB adicionado!");
  }

  function handleDeleteCdb(id: string) {
    saveInvestments(investments.filter((it) => it.id !== id));
  }

  const cdiAnnual = parseNumber(cdiAnnualText) / 100;

  const cdbComputed = useMemo(() => {
    let totalInvested = 0;
    let totalCurrent = 0;

    const rows = investments.map((inv) => {
      const days = daysBetween(inv.startDate);
      const annualRate = cdiAnnual * (inv.cdiPercent / 100);
      const dailyRate = Math.pow(1 + annualRate, 1 / 365) - 1;
      const currentBrl = inv.investedBrl * Math.pow(1 + dailyRate, days);
      const yieldBrl = currentBrl - inv.investedBrl;

      totalInvested += inv.investedBrl;
      totalCurrent += currentBrl;

      return { ...inv, days, currentBrl, yieldBrl };
    });

    const totalYield = totalCurrent - totalInvested;
    return { rows, totalInvested, totalCurrent, totalYield };
  }, [investments, cdiAnnual]);

  const rateSafe = exchangeRate > 0 ? exchangeRate : 1;
  const cdbInNzd = cdbComputed.totalCurrent / rateSafe;
  const caixaNzd = totalBudgetSavings - cdbInNzd;
  const caixaBrlEquiv = caixaNzd * rateSafe;

  const groupBalances = useMemo(() => {
    const bal: Record<string, number> = {};
    members.forEach((m) => (bal[m.id] = 0));

    expenses.forEach((ex) => {
      if (ex.settled) return;
      if (!ex.split_with || ex.split_with.length === 0) return;
      const participants = Array.from(new Set([ex.paid_by, ...ex.split_with]));
      if (participants.length < 2) return;
      const share = Number(ex.amount) / participants.length;

      participants.forEach((pid) => {
        if (pid === ex.paid_by) {
          bal[pid] = (bal[pid] ?? 0) + share * (participants.length - 1);
        } else {
          bal[pid] = (bal[pid] ?? 0) - share;
        }
      });
    });

    return bal;
  }, [members, expenses]);

  const myGroupBalance = groupBalances[userId] ?? 0;

  function memberName(id: string) {
    return members.find((m) => m.id === id)?.name ?? "Amigo";
  }

  async function saveRevTag(memberId: string) {
    const tag = (revTags[memberId] ?? "").trim();
    const next = { ...revTags, [memberId]: tag };
    setRevTags(next);
    try {
      localStorage.setItem(revTagsStorageKey, JSON.stringify(next));
    } catch {}
    try {
      await supabase.from("profiles").update({ revtag: tag }).eq("id", memberId);
    } catch {}
    onToast("Revtag salvo!");
  }

  async function settleBetween(creditorId: string, debtorId: string, amount: number) {
    try {
      for (const ex of expenses) {
        if (ex.settled || !ex.split_with?.length) continue;
        if (ex.paid_by === creditorId && ex.split_with.includes(debtorId)) {
          await supabase.from("quick_expenses").update({ settled: true }).eq("id", ex.id);
        }
        if (ex.paid_by === debtorId && ex.split_with.includes(creditorId)) {
          await supabase.from("quick_expenses").update({ settled: true }).eq("id", ex.id);
        }
      }
      await onRefreshExpenses();
      onToast(`Acerto registrado: ${memberName(debtorId)} → ${memberName(creditorId)} (${formatNzd(amount)})`);
    } catch {
      onToast("Erro ao marcar como acertado.", true);
    }
  }

  async function copyToClipboard(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      onToast("Não foi possível copiar.", true);
    }
  }

  const settlements: Array<{ from: string; to: string; amount: number }> = [];
  const positives = Object.entries(groupBalances).filter(([, v]) => v > 0.01);
  const negatives = Object.entries(groupBalances).filter(([, v]) => v < -0.01);
  negatives.forEach(([debtor, debtVal]) => {
    let remaining = Math.abs(debtVal);
    for (const [creditor, credVal] of positives) {
      if (remaining <= 0.01) break;
      const pay = Math.min(remaining, credVal);
      if (pay > 0.01) {
        settlements.push({ from: debtor, to: creditor, amount: pay });
        remaining -= pay;
      }
    }
  });

  return (
    <div className="space-y-6 pb-28">
      {/* 1 · ACERTO DO GRUPO */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800 text-[10px] font-bold text-zinc-300">
              1
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                Acerto do grupo
              </h2>
              <p className="text-[11px] text-zinc-500">
                Saldo líquido entre os participantes
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
              Math.abs(myGroupBalance) < 0.01
                ? "bg-emerald-500/15 text-emerald-300"
                : myGroupBalance > 0
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-red-500/15 text-red-300"
            }`}
          >
            {Math.abs(myGroupBalance) < 0.01
              ? "Tudo em dia"
              : myGroupBalance > 0
              ? `+${formatNzd(myGroupBalance)} a receber`
              : `-${formatNzd(Math.abs(myGroupBalance))} a pagar`}
          </span>
        </div>

        <div className="mt-4 space-y-2">
          {members.map((m) => {
            const bal = groupBalances[m.id] ?? 0;
            return (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-xs font-bold text-indigo-300">
                    {m.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-100">
                      {m.name} {m.id === userId ? "(Você)" : ""}
                    </p>
                    <p
                      className={`text-[11px] font-semibold ${
                        Math.abs(bal) < 0.01
                          ? "text-zinc-500"
                          : bal > 0
                          ? "text-emerald-400"
                          : "text-red-400"
                      }`}
                    >
                      {Math.abs(bal) < 0.01
                        ? "Zerado"
                        : bal > 0
                        ? `+${formatNzd(bal)} a receber`
                        : `-${formatNzd(Math.abs(bal))} a pagar`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="@revtag"
                    value={revTags[m.id] ?? ""}
                    onChange={(e) =>
                      setRevTags((p) => ({ ...p, [m.id]: e.target.value }))
                    }
                    className="w-[115px] rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    onClick={() => saveRevTag(m.id)}
                    className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
            Transferências sugeridas para zerar
          </p>

          {settlements.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-800 px-3 py-4 text-center text-xs text-zinc-500">
              Nenhuma pendência no grupo.
            </p>
          ) : (
            <div className="space-y-2">
              {settlements.map((s, idx) => {
                const tag = revTags[s.to] || "@revtag";
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5"
                  >
                    <div className="text-xs">
                      <p className="font-semibold text-zinc-100">
                        {memberName(s.from)} → {memberName(s.to)}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {formatNzd(s.amount)} · {tag}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyToClipboard(`${tag} ${s.amount.toFixed(2)}`, `${idx}-copy`)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800"
                      >
                        {copiedId === `${idx}-copy` ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        Copiar
                      </button>
                      <button
                        type="button"
                        onClick={() => settleBetween(s.to, s.from, s.amount)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-semibold text-white hover:bg-indigo-500"
                      >
                        Acertado
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 2 · INVESTIMENTOS CDB */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2 border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800 text-[10px] font-bold text-zinc-300">
              2
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
              <TrendingUp className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-white">Investimentos CDB (R$)</h2>
              <p className="text-[11px] text-zinc-500">
                Rendimento calculado automaticamente todo dia
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1 text-[11px] text-zinc-300">
            <RefreshCw className="h-3 w-3 text-emerald-400" />
            Hoje
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/50 px-3 py-2 text-xs">
            <span className="text-zinc-400">Cotação NZD → BRL</span>
            <input
              type="text"
              inputMode="decimal"
              value={rateText}
              onChange={(e) => handleRateChange(e.target.value)}
              className="w-20 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-right font-bold text-zinc-100 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/50 px-3 py-2 text-xs">
            <span className="text-zinc-400">CDI anual (%)</span>
            <input
              type="text"
              inputMode="decimal"
              value={cdiAnnualText}
              onChange={(e) => handleCdiAnnualChange(e.target.value)}
              className="w-20 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-right font-bold text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
            <p className="text-[11px] text-zinc-500">Valor atual (R$)</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-emerald-400">
              {formatBrl(cdbComputed.totalCurrent)}
            </p>
            <p className="text-[10px] text-zinc-500">
              Investido: {formatBrl(cdbComputed.totalInvested)}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
            <p className="text-[11px] text-zinc-500">Rendimento acumulado</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-teal-300">
              +{formatBrl(cdbComputed.totalYield)}
            </p>
            <p className="text-[10px] text-zinc-500">
              ≈ {formatNzDollar(cdbInNzd)} NZD
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
            Adicionar CDB
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              placeholder="Instituição (ex.: Nubank)"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
            />

            <select
              value={cdiPercent}
              onChange={(e) => setCdiPercent(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            >
              {Array.from({ length: 21 }, (_, i) => 100 + i).map((pct) => (
                <option key={pct} value={String(pct)}>
                  {pct}% do CDI
                </option>
              ))}
            </select>

            <div className="flex gap-1.5">
              <input
                type="text"
                inputMode="decimal"
                placeholder="Valor (R$)"
                value={investedText}
                onChange={(e) => setInvestedText(e.target.value.replace(/[^0-9.,-]/g, ""))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddCdb();
                }}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-right text-xs font-bold tabular-nums text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCdb}
                className="flex shrink-0 items-center justify-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {cdbComputed.rows.length > 0 && (
          <div className="mt-3 space-y-2">
            {cdbComputed.rows.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/50 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-emerald-300">
                    <Landmark className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-100">
                      {inv.institution}
                    </p>
                    <p className="text-[10px] text-zinc-500">
                      {inv.cdiPercent}% CDI · {inv.days} {inv.days === 1 ? "dia" : "dias"} rendendo
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <p className="text-xs font-bold tabular-nums text-emerald-400">
                      {formatBrl(inv.currentBrl)}
                    </p>
                    <p className="text-[10px] text-teal-300">
                      +{formatBrl(inv.yieldBrl)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCdb(inv.id)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-500 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3 · CAIXA NA NOVA ZELÂNDIA */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-zinc-800 pb-3">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800 text-[10px] font-bold text-zinc-300">
            3
          </span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500/15 text-sky-300">
            <Wallet className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-white">Caixa na Nova Zelândia</h2>
            <p className="text-[11px] text-zinc-500">
              Economia do orçamento menos o que já está investido em CDB
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
            <p className="text-[11px] text-zinc-500">Ainda em caixa (NZD)</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-sky-300">
              {formatNzDollar(caixaNzd)}
            </p>
            <p className="text-[11px] text-zinc-500">
              ≈ {formatBrl(caixaBrlEquiv)}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-zinc-400">Economia no orçamento</span>
              <span className="font-semibold text-zinc-200">
                {formatNzDollar(totalBudgetSavings)}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between">
              <span className="text-zinc-400">Já em CDB (convertido)</span>
              <span className="font-semibold text-emerald-300">
                −{formatNzDollar(cdbInNzd)}
              </span>
            </div>
            <div className="mt-2 flex justify-between border-t border-zinc-800 pt-1.5 font-bold">
              <span className="text-zinc-300">Caixa NZD</span>
              <span className="text-sky-300">{formatNzDollar(caixaNzd)}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}