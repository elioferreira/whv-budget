"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Wallet, Plus, Trash2, Target, PiggyBank, Landmark, TrendingUp, ShieldCheck,
  CircleDollarSign, Copy, Check, Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { GroupMember, QuickExpenseItem } from "@/types/budget";

type WalletCategory = "Reserva" | "Investimento" | "KiwiSaver" | "Conta" | "Outro";

const CATEGORIES: {
  key: WalletCategory;
  color: string; bg: string; border: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "Reserva", color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/15", border: "border-emerald-500/30", Icon: PiggyBank },
  { key: "Investimento", color: "text-blue-600 dark:text-blue-400", bg: "bg-blue-500/15", border: "border-blue-500/30", Icon: TrendingUp },
  { key: "KiwiSaver", color: "text-teal-600 dark:text-teal-400", bg: "bg-teal-500/15", border: "border-teal-500/30", Icon: ShieldCheck },
  { key: "Conta", color: "text-purple-600 dark:text-purple-400", bg: "bg-purple-500/15", border: "border-purple-500/30", Icon: Landmark },
  { key: "Outro", color: "text-zinc-700 dark:text-zinc-300", bg: "bg-zinc-500/15", border: "border-zinc-500/30", Icon: CircleDollarSign },
];

const CAT_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.key, c])) as Record<
  WalletCategory,
  (typeof CATEGORIES)[number]
>;

type WalletItem = {
  id: string;
  name: string;
  category: WalletCategory;
  amount: number;
  created_at: string;
};

const numberBR = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatNzd = (v: number) => `$${numberBR.format(Number(v) || 0)}`;
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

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
  const [category, setCategory] = useState<WalletCategory>("Reserva");
  const [amountText, setAmountText] = useState("");
  const [goalText, setGoalText] = useState("");
  const [revTags, setRevTags] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const storageKey = `whv:wallet:${userId}`;
  const goalKey = `whv:wallet_goal:${userId}`;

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
            name: String(it.name ?? "Carteira"),
            category: (it.category in CAT_MAP ? it.category : "Outro") as WalletCategory,
            amount: Number(it.amount ?? 0),
            created_at: String(it.created_at ?? new Date().toISOString()),
          }));
        }
      }
      const savedGoal = localStorage.getItem(goalKey);
      if (savedGoal) setGoalText(savedGoal);
    } catch {
      localItems = [];
    }

    apply(localItems);
    setLoading(false);

    async function syncDb() {
      try {
        const { data, error } = await supabase
          .from("wallet_items")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });

        if (error || !data) return;

        const dbItems: WalletItem[] = data.map((r) => ({
          id: String(r.id),
          name: String(r.name ?? "Carteira"),
          category: (r.category in CAT_MAP ? r.category : "Outro") as WalletCategory,
          amount: Number(r.amount ?? 0),
          created_at: String(r.created_at ?? new Date().toISOString()),
        }));

        if (dbItems.length > 0) apply(dbItems);
      } catch {}
    }

    syncDb();

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const totalWallet = useMemo(
    () => items.reduce((sum, it) => sum + Number(it.amount || 0), 0),
    [items]
  );

  const goalValue = parseNumber(goalText);
  const goalProgress = goalValue > 0 ? Math.min(100, (totalWallet / goalValue) * 100) : 0;
  const remainingGoal = Math.max(0, goalValue - totalWallet);

  const byCategory = useMemo(() => {
    const map: Record<WalletCategory, number> = {
      Reserva: 0, Investimento: 0, KiwiSaver: 0, Conta: 0, Outro: 0,
    };
    items.forEach((it) => {
      map[it.category] = (map[it.category] ?? 0) + Number(it.amount || 0);
    });
    return map;
  }, [items]);

  // ================= ACERTO REVOLUT (SPLITWISE SIMPLIFICADO) =================
  const groupBalances = useMemo(() => {
    const bal: Record<string, number> = {};
    members.forEach((m) => (bal[m.id] = 0));

    // Cada gasto dividido: quem pagou recebe dos outros; cada um paga sua parte a quem pagou
    expenses.forEach((ex) => {
      if (!ex.split_with || ex.split_with.length === 0) return;
      const participants = Array.from(new Set([ex.paid_by, ...ex.split_with]));
      if (participants.length < 2) return;
      const share = Number(ex.amount) / participants.length;

      participants.forEach((pid) => {
        if (pid === ex.paid_by) {
          bal[pid] = (bal[pid] ?? 0) + (share * (participants.length - 1));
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

  async function handleDelete(id: string) {
    const next = items.filter((it) => it.id !== id);
    setItems(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
    try {
      await supabase.from("wallet_items").delete().eq("id", id).eq("user_id", userId);
    } catch {}
  }

  async function handleAdd() {
    const value = parseNumber(amountText);
    if (!name.trim()) { onToast("Dê um nome para a carteira/ativo.", true); return; }
    if (value <= 0) { onToast("Informe um valor maior que zero.", true); return; }

    const newItem: WalletItem = {
      id: crypto.randomUUID(),
      name: name.trim(),
      category,
      amount: value,
      created_at: new Date().toISOString(),
    };

    const next = [newItem, ...items];
    setItems(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
    setName("");
    setAmountText("");
    onToast("Adicionado à carteira!");
    try {
      await supabase.from("wallet_items").insert({
        id: newItem.id, user_id: userId, name: newItem.name,
        category: newItem.category, amount: newItem.amount, created_at: newItem.created_at,
      });
    } catch {}
  }

  function handleGoalChange(val: string) {
    setGoalText(val);
    try { localStorage.setItem(goalKey, val); } catch {}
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
    // Marca como acertados os gastos divididos envolvendo esses dois; simplificação: marca settled=true nos do grupo atual
    try {
      for (const ex of expenses) {
        if (!ex.split_with?.length) continue;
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

  // Lista simplificada de dívidas (quem deve para quem)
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
    <div className="space-y-5 pb-28">
      <section className="rounded-2xl border border-teal-500/30 bg-gradient-to-b from-teal-50 to-white p-5 shadow-sm dark:from-teal-950/50 dark:to-zinc-900/90">
        <div className="flex items-center justify-between border-b border-teal-500/30 pb-2.5">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-teal-700 dark:text-teal-300" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
              Carteira & Investimentos
            </h2>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-teal-500/20 bg-white/80 px-4 py-3 dark:bg-zinc-950/50">
            <p className="text-[11px] uppercase text-zinc-500 dark:text-zinc-400">Total na carteira</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-teal-800 dark:text-teal-200">
              {formatNzd(totalWallet)}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {brl.format(totalWallet * exchangeRate)}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3">
            <p className="text-[11px] uppercase text-emerald-700/80 dark:text-emerald-300/80">Economia no WHV Finance</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
              {formatNzd(totalBudgetSavings)}
            </p>
            <p className="text-[11px] text-emerald-700/70 dark:text-emerald-200/70">
              {brl.format(totalBudgetSavings * exchangeRate)}
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white/80 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1 text-[11px] uppercase text-zinc-500 dark:text-zinc-400">
                <Target className="h-3.5 w-3.5 text-teal-600 dark:text-teal-300" />
                Meta (NZD)
              </p>
              {goalValue > 0 && (
                <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300">
                  {goalProgress.toFixed(0)}%
                </span>
              )}
            </div>
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ex.: 15000"
              value={goalText}
              onChange={(e) => handleGoalChange(e.target.value.replace(/[^0-9.,]/g, ""))}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-right text-sm font-bold tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-teal-500 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950/80 dark:text-zinc-100 dark:placeholder:text-zinc-600"
            />
            {goalValue > 0 && (
              <div className="mt-2">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-400 transition-all" style={{ width: `${goalProgress}%` }} />
                </div>
                <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                  Faltam {formatNzd(remainingGoal)} para a meta
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {CATEGORIES.map((cat) => (
            <div key={cat.key} className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white/70 px-2.5 py-2 dark:border-zinc-800/80 dark:bg-zinc-950/40">
              <div>
                <p className={`text-[10px] font-semibold ${cat.color}`}>{cat.key}</p>
                <p className="text-xs font-bold tabular-nums text-zinc-800 dark:text-zinc-200">
                  {formatNzd(byCategory[cat.key] ?? 0)}
                </p>
              </div>
              <cat.Icon className={`h-4 w-4 ${cat.color}`} />
            </div>
          ))}
        </div>
      </section>

      {/* ACERTO REVOLUT DO GRUPO */}
      <section className="rounded-2xl border border-indigo-500/30 bg-gradient-to-b from-indigo-50 to-white p-5 shadow-sm dark:from-indigo-950/40 dark:to-zinc-900/90">
        <div className="flex items-center justify-between border-b border-indigo-500/30 pb-2.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-700 dark:text-indigo-300" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              Grupo Revolut — Acerto Consolidado
            </h2>
          </div>
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
            Math.abs(myGroupBalance) < 0.01
              ? "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              : myGroupBalance > 0
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : "bg-red-500/15 text-red-700 dark:text-red-300"
          }`}>
            {Math.abs(myGroupBalance) < 0.01
              ? "Tudo em dia"
              : myGroupBalance > 0
              ? `Você tem +${formatNzd(myGroupBalance)} a receber`
              : `Você deve ${formatNzd(Math.abs(myGroupBalance))}`}
          </span>
        </div>

        {/* Revtags */}
        <div className="mt-4 space-y-2">
          {members.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white/80 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950/50">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {m.name} {m.id === userId ? "(Você)" : ""}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{m.email}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="@revtag"
                  value={revTags[m.id] ?? ""}
                  onChange={(e) => setRevTags((p) => ({ ...p, [m.id]: e.target.value }))}
                  className="w-[120px] rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 placeholder:text-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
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
          ))}
        </div>

        {/* Acertos simplificados */}
        <div className="mt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-indigo-700/80 dark:text-indigo-300/80">
            Transferências para zerar o grupo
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
                  <div key={idx} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                    <div className="text-xs">
                      <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {memberName(s.from)} → {memberName(s.to)}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Revolut: {tag}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyToClipboard(`${tag} ${s.amount.toFixed(2)}`, `${idx}-copy`)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        {copiedId === `${idx}-copy` ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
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

      {/* ADICIONAR À CARTEIRA */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/90 sm:p-5">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
          Adicionar à carteira
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">
              Nome (ex.: Revolut NZD, Fundo Campervan, KiwiSaver)
            </label>
            <input
              type="text"
              placeholder="Onde está o dinheiro?"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-teal-500 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950/70 dark:text-zinc-100 dark:placeholder:text-zinc-600"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Valor (NZD)</label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value.replace(/[^0-9.,-]/g, ""))}
              onKeyDown={(e) => { if (e.key === "Enter") handleAdd(); }}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-right text-sm font-bold tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-teal-500 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950/70 dark:text-zinc-100 dark:placeholder:text-zinc-600"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="mb-1 block text-[11px] text-zinc-500 dark:text-zinc-400">Tipo</label>
            <div className="flex gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as WalletCategory)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-sm text-zinc-900 focus:border-teal-500 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950/70 dark:text-zinc-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>{c.key}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAdd}
                className="flex h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg bg-teal-600 px-3 text-xs font-bold text-white transition hover:bg-teal-500"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/90 sm:p-5">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
          Itens na carteira ({items.length})
        </h3>
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800">
            Nenhum valor alocado ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((it) => {
              const cat = CAT_MAP[it.category] ?? CAT_MAP.Outro;
              return (
                <div key={it.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-950/50">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${cat.border} ${cat.bg} ${cat.color}`}>
                      <cat.Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{it.name}</p>
                      <p className={`text-[11px] ${cat.color}`}>{it.category}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-zinc-900 dark:text-zinc-100">{formatNzd(it.amount)}</p>
                      <p className="text-[10px] text-zinc-500">{brl.format(it.amount * exchangeRate)}</p>
                    </div>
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