"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  Plus,
  Trash2,
  Target,
  TrendingUp,
  Landmark,
  PiggyBank,
  ShieldCheck,
  Copy,
  Check,
  Sparkles,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { GroupMember, QuickExpenseItem } from "@/types/budget";

type BrCategory = "CDI 100%" | "CDI 102%" | "Tesouro Selic" | "CDB" | "Poupança" | "Ações/FIIs";

const CATEGORIES: {
  key: BrCategory;
  yieldPctCdi: number;
  color: string;
  bg: string;
  border: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "CDI 102%", yieldPctCdi: 1.02, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/15", border: "border-emerald-500/30", Icon: TrendingUp },
  { key: "CDI 100%", yieldPctCdi: 1.0, color: "text-sky-600 dark:text-sky-400", bg: "bg-sky-500/15", border: "border-sky-500/30", Icon: PiggyBank },
  { key: "Tesouro Selic", yieldPctCdi: 0.98, color: "text-teal-600 dark:text-teal-400", bg: "bg-teal-500/15", border: "border-teal-500/30", Icon: ShieldCheck },
  { key: "CDB", yieldPctCdi: 0.95, color: "text-indigo-600 dark:text-indigo-400", bg: "bg-indigo-500/15", border: "border-indigo-500/30", Icon: Landmark },
  { key: "Ações/FIIs", yieldPctCdi: 1.15, color: "text-purple-600 dark:text-purple-400", bg: "bg-purple-500/15", border: "border-purple-500/30", Icon: Sparkles },
  { key: "Poupança", yieldPctCdi: 0.7, color: "text-zinc-600 dark:text-zinc-300", bg: "bg-zinc-500/15", border: "border-zinc-500/30", Icon: Wallet },
];

const CAT_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.key, c])) as Record<
  BrCategory,
  (typeof CATEGORIES)[number]
>;

type WalletItem = {
  id: string;
  name: string;
  category: BrCategory;
  amount: number;
  created_at: string;
};

const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const formatBrl = (v: number) => brlFmt.format(Number(v) || 0);
const numberBR = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatNzd = (v: number) => `$${numberBR.format(Number(v) || 0)}`;

function parseNumber(str: string): number {
  const cleaned = str.replace(",", ".").replace(/[^0-9.-]/g, "");
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

type Props = {
  userId: string;
  members: GroupMember[];
  expenses: QuickExpenseItem[];
  exchangeRate: number;
  totalBudgetSavings: number;
  onToast: (text: string, isError?: boolean) => void;
  onRefreshExpenses: () => Promise<void>;
};

export default function WalletManager({
  userId,
  members,
  expenses,
  exchangeRate,
  totalBudgetSavings,
  onToast,
  onRefreshExpenses,
}: Props) {
  const supabase = createClient();

  const [items, setItems] = useState<WalletItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<BrCategory>("CDI 102%");
  const [amountText, setAmountText] = useState("");
  const [goalText, setGoalText] = useState("");
  const [cdiRateText, setCdiRateText] = useState("10.75");
  const [revTags, setRevTags] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const storageKey = `whv:wallet_br:${userId}`;
  const goalKey = `whv:wallet_goal_br:${userId}`;
  const cdiKey = `whv:wallet_cdi:${userId}`;

  useEffect(() => {
    setRevTags((prev) => {
      const next = { ...prev };
      members.forEach((m) => {
        if (next[m.id] === undefined && m.revtag) next[m.id] = m.revtag;
      });
      return next;
    });
  }, [members]);

  useEffect(() => {
    let mounted = true;

    function apply(next: WalletItem[]) {
      if (!mounted) return;
      setItems(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
    }

    let localItems: WalletItem[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          localItems = parsed.map((it) => ({
            id: String(it.id ?? crypto.randomUUID()),
            name: String(it.name ?? "Investimento"),
            category: (it.category in CAT_MAP ? it.category : "CDI 102%") as BrCategory,
            amount: Number(it.amount ?? 0),
            created_at: String(it.created_at ?? new Date().toISOString()),
          }));
        }
      }
      const savedGoal = localStorage.getItem(goalKey);
      if (savedGoal) setGoalText(savedGoal);
      const savedCdi = localStorage.getItem(cdiKey);
      if (savedCdi) setCdiRateText(savedCdi);
    } catch {
      localItems = [];
    }

    apply(localItems);
    setLoading(false);
  }, [userId, storageKey, goalKey, cdiKey]);

  const totalWalletBrl = useMemo(
    () => items.reduce((sum, it) => sum + Number(it.amount || 0), 0),
    [items]
  );

  const goalValue = parseNumber(goalText);
  const goalProgress = goalValue > 0 ? Math.min(100, (totalWalletBrl / goalValue) * 100) : 0;
  const remainingGoal = Math.max(0, goalValue - totalWalletBrl);

  const cdiAnnual = parseNumber(cdiRateText) / 100;

  const estimatedMonthlyYield = useMemo(() => {
    return items.reduce((sum, it) => {
      const cat = CAT_MAP[it.category] ?? CAT_MAP["CDI 102%"];
      const annual = cdiAnnual * cat.yieldPctCdi;
      const monthly = (Math.pow(1 + annual, 1 / 12) - 1) * Number(it.amount || 0);
      return sum + monthly;
    }, 0);
  }, [items, cdiAnnual]);

  const estimatedYearlyYield = useMemo(() => {
    return items.reduce((sum, it) => {
      const cat = CAT_MAP[it.category] ?? CAT_MAP["CDI 102%"];
      const annual = cdiAnnual * cat.yieldPctCdi;
      return sum + annual * Number(it.amount || 0);
    }, 0);
  }, [items, cdiAnnual]);

  const motivationMessage = useMemo(() => {
    if (totalWalletBrl <= 0) return null;
    if (goalValue > 0 && totalWalletBrl >= goalValue) {
      return "🎉 Parabéns! Você atingiu sua meta de investimentos!";
    }
    const tens = Math.floor(totalWalletBrl / 10000);
    if (tens >= 1) {
      return `✨ Você já passou de R$ ${tens * 10} mil acumulados no Brasil!`;
    }
    return null;
  }, [totalWalletBrl, goalValue]);

  const byCategory = useMemo(() => {
    const map: Record<BrCategory, number> = {
      "CDI 100%": 0,
      "CDI 102%": 0,
      "Tesouro Selic": 0,
      CDB: 0,
      Poupança: 0,
      "Ações/FIIs": 0,
    };
    items.forEach((it) => {
      map[it.category] = (map[it.category] ?? 0) + Number(it.amount || 0);
    });
    return map;
  }, [items]);

  // ================= ACERTO REVOLUT (CORRIGIDO: ignora settled) =================
  const groupBalances = useMemo(() => {
    const bal: Record<string, number> = {};
    members.forEach((m) => (bal[m.id] = 0));

    expenses.forEach((ex) => {
      if (ex.settled) return; // <-- não conta dívidas já acertadas!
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

  async function handleAdd() {
    const value = parseNumber(amountText);
    if (!name.trim()) {
      onToast("Dê um nome para o investimento.", true);
      return;
    }
    if (value <= 0) {
      onToast("Informe um valor maior que zero.", true);
      return;
    }

    const newItem: WalletItem = {
      id: crypto.randomUUID(),
      name: name.trim(),
      category,
      amount: value,
      created_at: new Date().toISOString(),
    };

    const next = [newItem, ...items];
    setItems(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
    setName("");
    setAmountText("");
    onToast("Investimento adicionado à carteira!");
  }

  async function handleDelete(id: string) {
    const next = items.filter((it) => it.id !== id);
    setItems(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  }

  function handleGoalChange(val: string) {
    setGoalText(val);
    try {
      localStorage.setItem(goalKey, val);
    } catch {}
  }

  function handleCdiChange(val: string) {
    setCdiRateText(val);
    try {
      localStorage.setItem(cdiKey, val);
    } catch {}
  }

  async function saveRevTag(memberId: string) {
    const tag = (revTags[memberId] ?? "").trim();
    try {
      await supabase.from("profiles").update({ revtag: tag }).eq("id", memberId);
      onToast("Revtag salvo!");
    } catch {
      onToast("Não foi possível salvar o revtag.", true);
    }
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

  if (loading) return <p className="p-6 text-sm text-zinc-500">Carregando carteira...</p>;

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
    <div className="space-y-5 pb-32">
      {/* 1. GRUPO REVOLUT — ACERTO CONSOLIDADO (AGORA NO TOPO) */}
      <section className="rounded-2xl border border-indigo-500/30 bg-gradient-to-b from-indigo-50/80 to-white p-5 shadow-sm dark:from-indigo-950/40 dark:to-zinc-900/90">
        <div className="flex items-center justify-between border-b border-indigo-500/20 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                Grupo Revolut — Acerto Consolidado
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Saldo líquido entre os {Math.max(members.length, 1)} participantes
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
              Math.abs(myGroupBalance) < 0.01
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : myGroupBalance > 0
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "bg-red-500/15 text-red-700 dark:text-red-300"
            }`}
          >
            {Math.abs(myGroupBalance) < 0.01
              ? "Tudo em dia"
              : myGroupBalance > 0
              ? `+${formatNzd(myGroupBalance)} a receber`
              : `-${formatNzd(Math.abs(myGroupBalance))} a pagar`}
          </span>
        </div>

        {/* Membros + revtags + saldo individual */}
        <div className="mt-4 space-y-2">
          {members.map((m) => {
            const bal = groupBalances[m.id] ?? 0;
            return (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white/80 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/50"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                    {m.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {m.name} {m.id === userId ? "(Você)" : ""}
                    </p>
                    <p
                      className={`text-[11px] font-semibold ${
                        Math.abs(bal) < 0.01
                          ? "text-zinc-500"
                          : bal > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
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
                    className="w-[115px] rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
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

        {/* Transferências para zerar */}
        <div className="mt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-indigo-700/80 dark:text-indigo-300/80">
            Transferências sugeridas para zerar
          </p>

          {settlements.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-300 px-3 py-4 text-center text-xs text-zinc-500 dark:border-zinc-800">
              Nenhuma pendência no grupo.
            </p>
          ) : (
            <div className="space-y-2">
              {settlements.map((s, idx) => {
                const tag = revTags[s.to] || "@revtag";
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60"
                  >
                    <div className="text-xs">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {memberName(s.from)} → {memberName(s.to)}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {formatNzd(s.amount)} · Revolut: {tag}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyToClipboard(`${tag} ${s.amount.toFixed(2)}`, `${idx}-copy`)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        {copiedId === `${idx}-copy` ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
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

      {/* 2. INVESTIMENTOS BRASIL (CDI) */}
      <section className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-50 to-white p-5 shadow-sm dark:from-emerald-950/40 dark:to-zinc-900/90">
        <div className="flex items-center justify-between border-b border-emerald-500/30 pb-2.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Investimentos no Brasil (R$)
            </h2>
          </div>
          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
            CDI / Renda Fixa
          </span>
        </div>

        {motivationMessage && (
          <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-200">
            {motivationMessage}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-emerald-500/20 bg-white/80 px-4 py-3 dark:bg-zinc-950/50">
            <p className="text-[11px] uppercase text-zinc-500 dark:text-zinc-400">Total investido</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
              {formatBrl(totalWalletBrl)}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              ≈ {formatNzd(totalWalletBrl / (exchangeRate || 1))} NZD
            </p>
          </div>

          <div className="rounded-xl border border-sky-500/20 bg-sky-500/10 px-4 py-3">
            <p className="text-[11px] uppercase text-sky-700/80 dark:text-sky-300/80">
              Rendimento estimado
            </p>
            <p className="mt-1 text-base font-bold tabular-nums text-sky-700 dark:text-sky-300">
              +{formatBrl(estimatedMonthlyYield)} / mês
            </p>
            <p className="text-[11px] text-sky-700/70 dark:text-sky-200/70">
              +{formatBrl(estimatedYearlyYield)} / ano
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white/80 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1 text-[11px] uppercase text-zinc-500 dark:text-zinc-400">
                <Target className="h-3.5 w-3.5 text-emerald-600" />
                Meta (R$)
              </p>
              {goalValue > 0 && (
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  {goalProgress.toFixed(0)}%
                </span>
              )}
            </div>
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ex.: 50000"
              value={goalText}
              onChange={(e) => handleGoalChange(e.target.value.replace(/[^0-9.,]/g, ""))}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-right text-sm font-bold tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950/80 dark:text-zinc-100"
            />
            {goalValue > 0 && (
              <div className="mt-2">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-400 transition-all"
                    style={{ width: `${goalProgress}%` }}
                  />
                </div>
                <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                  Faltam {formatBrl(remainingGoal)}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white/80 px-3.5 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950/50">
          <span className="text-zinc-600 dark:text-zinc-300">
            Taxa CDI anual estimada (%)
          </span>
          <input
            type="text"
            inputMode="decimal"
            value={cdiRateText}
            onChange={(e) => handleCdiChange(e.target.value.replace(/[^0-9.,]/g, ""))}
            className="w-20 rounded-lg border border-zinc-300 bg-white px-2 py-1 text-right font-bold text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CATEGORIES.map((cat) => (
            <div
              key={cat.key}
              className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white/70 px-2.5 py-2 dark:border-zinc-800/80 dark:bg-zinc-950/40"
            >
              <div>
                <p className={`text-[10px] font-semibold ${cat.color}`}>{cat.key}</p>
                <p className="text-xs font-bold tabular-nums text-zinc-800 dark:text-zinc-200">
                  {formatBrl(byCategory[cat.key] ?? 0)}
                </p>
              </div>
              <cat.Icon className={`h-4 w-4 ${cat.color}`} />
            </div>
          ))}
        </div>
      </section>

      {/* 3. ADICIONAR INVESTIMENTO */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/90 sm:p-5">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
          Adicionar investimento (R$)
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
              Nome (ex.: CDB Banco X, Tesouro 2029)
            </label>
            <input
              type="text"
              placeholder="Onde está investido?"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950/70 dark:text-zinc-100"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Valor (R$)</label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value.replace(/[^0-9.,-]/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAdd();
              }}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-right text-sm font-bold tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950/70 dark:text-zinc-100"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Tipo de rendimento</label>
            <div className="flex gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BrCategory)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950/70 dark:text-zinc-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.key}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAdd}
                className="flex h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition hover:bg-emerald-500"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. LISTA DE INVESTIMENTOS */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/90 sm:p-5">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
          Meus investimentos ({items.length})
        </h3>
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800">
            Nenhum investimento cadastrado ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((it) => {
              const cat = CAT_MAP[it.category] ?? CAT_MAP["CDI 102%"];
              const annual = cdiAnnual * cat.yieldPctCdi;
              const monthly = (Math.pow(1 + annual, 1 / 12) - 1) * Number(it.amount || 0);
              return (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-950/50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${cat.border} ${cat.bg} ${cat.color}`}
                    >
                      <cat.Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {it.name}
                      </p>
                      <p className={`text-[11px] ${cat.color}`}>
                        {it.category} · +{formatBrl(monthly)}/mês
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <p className="text-sm font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {formatBrl(it.amount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDelete(it.id)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-500 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}