"use client";

import { useEffect, useMemo, useState } from "react";
import {
  TrendingUp,
  Plus,
  Trash2,
  Landmark,
  RefreshCw,
  Check,
} from "lucide-react";

export type CdbInvestment = {
  id: string;
  institution: string;
  cdiPercent: number; // 100 a 120
  investedBrl: number;
  startDate: string; // YYYY-MM-DD
  createdAt: string;
};

const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const formatBrl = (v: number) => brlFmt.format(Number(v) || 0);
const numberBR = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatNzd = (v: number) => `NZ$ ${numberBR.format(Number(v) || 0)}`;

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
  exchangeRate: number;
  onExchangeRateChange: (v: number) => void;
};

export default function YieldTracker({
  userId,
  exchangeRate,
  onExchangeRateChange,
}: Props) {
  const [investments, setInvestments] = useState<CdbInvestment[]>([]);
  const [cdiAnnualText, setCdiAnnualText] = useState("13.65");

  const [institution, setInstitution] = useState("");
  const [cdiPercent, setCdiPercent] = useState("102");
  const [investedText, setInvestedText] = useState("");
  const [rateText, setRateText] = useState(() => String(exchangeRate || 3.9));

  const storageKey = `whv:cdb_investments:${userId}`;
  const cdiKey = `whv:cdi_annual`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setInvestments(parsed);
      }
      const savedCdi = localStorage.getItem(cdiKey);
      if (savedCdi) setCdiAnnualText(savedCdi);
    } catch {}
  }, [storageKey, cdiKey]);

  useEffect(() => {
    setRateText(String(exchangeRate || 3.9));
  }, [exchangeRate]);

  function saveInvestments(next: CdbInvestment[]) {
    setInvestments(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  }

  function handleCdiAnnualChange(val: string) {
    const cleaned = val.replace(/[^0-9.,]/g, "");
    setCdiAnnualText(cleaned);
    try {
      localStorage.setItem(cdiKey, cleaned);
    } catch {}
  }

  function handleRateChange(val: string) {
    const cleaned = val.replace(/[^0-9.,]/g, "");
    setRateText(cleaned);
    const num = parseNumber(cleaned);
    if (num > 0) onExchangeRateChange(num);
  }

  function handleAdd() {
    if (!institution.trim()) return;
    const invested = parseNumber(investedText);
    const pct = Math.min(120, Math.max(100, parseNumber(cdiPercent)));
    if (invested <= 0) return;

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
  }

  function handleDelete(id: string) {
    saveInvestments(investments.filter((it) => it.id !== id));
  }

  const cdiAnnual = parseNumber(cdiAnnualText) / 100;

  const computed = useMemo(() => {
    let totalInvested = 0;
    let totalCurrent = 0;

    const rows = investments.map((inv) => {
      const days = daysBetween(inv.startDate);
      const annualRate = cdiAnnual * (inv.cdiPercent / 100);
      const dailyRate = Math.pow(1 + annualRate, 1 / 365) - 1;
      const currentBrl = inv.investedBrl * Math.pow(1 + dailyRate, days);
      const yieldBrl = currentBrl - inv.investedBrl;
      const effectiveAnnualPct = (cdiAnnual * inv.cdiPercent); // ex 0.1365*1.02

      totalInvested += inv.investedBrl;
      totalCurrent += currentBrl;

      return {
        ...inv,
        days,
        currentBrl,
        yieldBrl,
        effectiveAnnualPct,
      };
    });

    const totalYield = totalCurrent - totalInvested;
    const totalNzdEquiv = exchangeRate > 0 ? totalCurrent / exchangeRate : 0;

    return { rows, totalInvested, totalCurrent, totalYield, totalNzdEquiv };
  }, [investments, cdiAnnual, exchangeRate]);

  return (
    <section className="rounded-2xl border border-teal-500/30 bg-gradient-to-b from-teal-950/40 to-zinc-900/90 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2 border-b border-teal-500/20 pb-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-teal-500/30 bg-teal-500/15 text-teal-300">
            <TrendingUp className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-white">Rendimento CDB (CDI)</h2>
            <p className="text-[11px] text-teal-200/60">
              Atualiza automaticamente todo dia
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1 text-[11px] text-zinc-300">
          <RefreshCw className="h-3 w-3 text-teal-400" />
          Hoje
        </div>
      </div>

      {/* COTAÇÃO NZD->BRL e CDI ANUAL */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/50 px-3 py-2 text-xs">
          <span className="text-zinc-400">Cotação NZD → BRL</span>
          <input
            type="text"
            inputMode="decimal"
            value={rateText}
            onChange={(e) => handleRateChange(e.target.value)}
            className="w-20 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-right font-bold text-zinc-100 focus:border-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
          />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/50 px-3 py-2 text-xs">
          <span className="text-zinc-400">CDI anual (%)</span>
          <input
            type="text"
            inputMode="decimal"
            value={cdiAnnualText}
            onChange={(e) => handleCdiAnnualChange(e.target.value)}
            className="w-20 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-right font-bold text-zinc-100 focus:border-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
          />
        </div>
      </div>

      {/* TOTAIS */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-teal-500/20 bg-teal-500/10 p-3">
          <p className="text-[11px] text-teal-200/70">Valor atual (R$)</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-teal-400">
            {formatBrl(computed.totalCurrent)}
          </p>
          <p className="text-[11px] text-zinc-400">
            Investido: {formatBrl(computed.totalInvested)}
          </p>
        </div>

        <div className="rounded-xl border border-teal-500/20 bg-teal-500/10 p-3">
          <p className="text-[11px] text-teal-200/70">Rendimento acumulado</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-teal-300">
            +{formatBrl(computed.totalYield)}
          </p>
          <p className="text-[11px] text-zinc-400">
            ≈ {formatNzd(computed.totalNzdEquiv)} NZD
          </p>
        </div>
      </div>

      {/* NOVO CDB */}
      <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
        <p className="mb-2 text-[11px] font-semibold tracking-wide text-zinc-400">
          Adicionar CDB
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            placeholder="Instituição (ex.: Nubank)"
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-400 focus:border-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
          />

          <select
            value={cdiPercent}
            onChange={(e) => setCdiPercent(e.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100 focus:border-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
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
                if (e.key === "Enter") handleAdd();
              }}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-right text-xs font-bold tabular-nums text-zinc-100 placeholder:text-zinc-400 focus:border-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
            />
            <button
              type="button"
              onClick={handleAdd}
              className="flex shrink-0 items-center justify-center gap-1 rounded-lg border border-teal-400/50 bg-teal-500/15 px-3 text-xs font-semibold text-teal-200 transition hover:bg-teal-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* LISTA */}
      {computed.rows.length > 0 && (
        <div className="mt-3 space-y-2">
          {computed.rows.map((inv) => (
            <div
              key={inv.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/50 px-3 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-teal-500/30 bg-teal-500/15 text-teal-300">
                  <Landmark className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-zinc-100">
                    {inv.institution}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    {inv.cdiPercent}% CDI · {inv.days} {inv.days === 1 ? "dia" : "dias"} rendendo
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="text-right">
                  <p className="text-xs font-bold tabular-nums text-teal-400">
                    {formatBrl(inv.currentBrl)}
                  </p>
                  <p className="text-[11px] text-teal-300">
                    +{formatBrl(inv.yieldBrl)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(inv.id)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}