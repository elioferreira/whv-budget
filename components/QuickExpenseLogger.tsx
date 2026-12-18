"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Trash2,
  Plus,
  Check,
  ShoppingCart,
  Fuel,
  Tent,
  Wifi,
  Sparkles,
  Package,
  Users,
  AlertTriangle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { GroupMember, QuickCategoryKey, QuickExpenseItem } from "@/types/budget";

const CATEGORIES: {
  key: QuickCategoryKey;
  label: string;
  short: string;
  color: string;
  bg: string;
  border: string;
  ring: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: "fuel",
    label: "Combustível",
    short: "Comb.",
    color: "text-emerald-300",
    bg: "bg-emerald-500/12",
    border: "border-emerald-500/35",
    ring: "ring-emerald-400/40",
    Icon: Fuel,
  },
  {
    key: "camping",
    label: "Campings / Estacionamento",
    short: "Camp.",
    color: "text-teal-300",
    bg: "bg-teal-500/12",
    border: "border-teal-500/35",
    ring: "ring-teal-400/40",
    Icon: Tent,
  },
  {
    key: "food",
    label: "Alimentação",
    short: "Alim.",
    color: "text-emerald-200",
    bg: "bg-emerald-500/15",
    border: "border-emerald-400/40",
    ring: "ring-emerald-400/40",
    Icon: ShoppingCart,
  },
  {
    key: "internet",
    label: "Internet",
    short: "Internet",
    color: "text-zinc-200",
    bg: "bg-zinc-500/15",
    border: "border-zinc-500/35",
    ring: "ring-emerald-400/40",
    Icon: Wifi,
  },
  {
    key: "leisure",
    label: "Lazer / Passeios",
    short: "Lazer",
    color: "text-emerald-300/90",
    bg: "bg-emerald-950/70",
    border: "border-emerald-700/40",
    ring: "ring-emerald-400/40",
    Icon: Sparkles,
  },
  {
    key: "contingencies",
    label: "Van / Imprevistos",
    short: "Imprev.",
    color: "text-zinc-300",
    bg: "bg-zinc-800/70",
    border: "border-zinc-700/70",
    ring: "ring-emerald-400/40",
    Icon: Package,
  },
];

const CAT_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.key, c])) as Record<
  QuickCategoryKey,
  (typeof CATEGORIES)[number]
>;

const numberBR = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatNzd = (v: number) => `$${numberBR.format(Number(v) || 0)}`;

function parseNumber(str: string): number {
  const cleaned = str.replace(",", ".").replace(/[^0-9.-]/g, "");
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

type Props = {
  userId: string;
  members: GroupMember[];
  monthLabel: string;
  lastWeekTotals: Record<QuickCategoryKey, number>;
  onApplyToDraft: (totals: Record<QuickCategoryKey, number>, count: number) => void;
  onPendingChange: (count: number) => void;
  onToast: (text: string, isError?: boolean) => void;
};

export default function QuickExpenseLogger({
  userId,
  members,
  monthLabel,
  lastWeekTotals,
  onApplyToDraft,
  onPendingChange,
  onToast,
}: Props) {
  const supabase = createClient();

  const [items, setItems] = useState<QuickExpenseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<QuickCategoryKey>("food");
  const [amountText, setAmountText] = useState("");
  const [description, setDescription] = useState("");

  const [splitGroup, setSplitGroup] = useState(false);
  const [paidBy, setPaidBy] = useState(userId);
  const [splitIds, setSplitIds] = useState<string[]>([]);

  const storageKey = `whv:quick:${userId}`;

  useEffect(() => {
    setSplitIds((prev) => {
      if (prev.length > 0) return prev;
      return members.map((m) => m.id);
    });
  }, [members]);

  useEffect(() => {
    let mounted = true;

    function apply(next: QuickExpenseItem[]) {
      if (!mounted) return;
      setItems(next);
      onPendingChange(next.length);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {}
    }

    let localItems: QuickExpenseItem[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          localItems = parsed.map((it) => ({
            id: String(it.id ?? crypto.randomUUID()),
            user_id: String(it.user_id ?? userId),
            category: (it.category in CAT_MAP ? it.category : "food") as QuickCategoryKey,
            description: String(it.description ?? ""),
            amount: Number(it.amount ?? 0),
            paid_by: String(it.paid_by ?? userId),
            split_with: Array.isArray(it.split_with) ? it.split_with.map(String) : [],
            expense_date: String(it.expense_date ?? new Date().toISOString().slice(0, 10)),
            settled: Boolean(it.settled),
            created_at: String(it.created_at ?? new Date().toISOString()),
          }));
        }
      }
    } catch {
      localItems = [];
    }

    apply(localItems);
    setLoading(false);

    async function syncFromDb() {
      try {
        const { data, error } = await supabase
          .from("quick_expenses")
          .select("*")
          .order("created_at", { ascending: false });

        if (error || !data) return;

        const dbItems: QuickExpenseItem[] = data.map((r) => ({
          id: String(r.id),
          user_id: String(r.user_id),
          category: (r.category in CAT_MAP ? r.category : "food") as QuickCategoryKey,
          description: String(r.description ?? ""),
          amount: Number(r.amount ?? 0),
          paid_by: String(r.paid_by ?? r.user_id),
          split_with: Array.isArray(r.split_with) ? r.split_with.map(String) : [],
          expense_date: String(r.expense_date ?? new Date().toISOString().slice(0, 10)),
          settled: Boolean(r.settled),
          created_at: String(r.created_at ?? new Date().toISOString()),
        }));

        if (dbItems.length > 0) apply(dbItems);
      } catch {}
    }

    syncFromDb();

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const totalsByCategory = useMemo(() => {
    const totals: Record<QuickCategoryKey, number> = {
      fuel: 0,
      camping: 0,
      food: 0,
      internet: 0,
      leisure: 0,
      contingencies: 0,
    };
    items.forEach((it) => {
      const total = Number(it.amount || 0);
      let myPart = total;
      if (it.split_with.length) {
        const participants = Array.from(new Set([it.paid_by, ...it.split_with]));
        myPart = participants.includes(userId) ? total / participants.length : 0;
      }
      totals[it.category] = (totals[it.category] ?? 0) + myPart;
    });
    return totals;
  }, [items, userId]);

  const myRealTotal = useMemo(
    () => Object.values(totalsByCategory).reduce((a, b) => a + b, 0),
    [totalsByCategory]
  );

  function toggleSplitId(id: string) {
    setSplitIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleAdd() {
    const amount = parseNumber(amountText);
    if (amount <= 0) {
      onToast("Digite um valor maior que zero.", true);
      return;
    }

    const participants = splitGroup ? Array.from(new Set([paidBy, ...splitIds])) : [];

    const newItem: QuickExpenseItem = {
      id: crypto.randomUUID(),
      user_id: userId,
      category: selectedCategory,
      description: description.trim() || CAT_MAP[selectedCategory].short,
      amount,
      paid_by: splitGroup ? paidBy : userId,
      split_with: splitGroup ? participants : [],
      expense_date: new Date().toISOString().slice(0, 10),
      settled: false,
      created_at: new Date().toISOString(),
    };

    const next = [newItem, ...items];
    setItems(next);
    onPendingChange(next.length);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}

    setAmountText("");
    setDescription("");

    try {
      await supabase.from("quick_expenses").insert({
        id: newItem.id,
        user_id: userId,
        category: newItem.category,
        description: newItem.description,
        amount: newItem.amount,
        paid_by: newItem.paid_by,
        split_with: newItem.split_with,
        expense_date: newItem.expense_date,
        settled: false,
        created_at: newItem.created_at,
      });
    } catch {}
  }

  async function handleDeleteItem(id: string) {
    const next = items.filter((it) => it.id !== id);
    setItems(next);
    onPendingChange(next.length);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
    try {
      await supabase.from("quick_expenses").delete().eq("id", id);
    } catch {}
  }

  async function handleClearAll() {
    if (items.length === 0) return;
    setItems([]);
    onPendingChange(0);
    try {
      localStorage.setItem(storageKey, JSON.stringify([]));
    } catch {}
    try {
      await supabase.from("quick_expenses").delete().eq("user_id", userId);
    } catch {}
    onToast("Anotações limpas.");
  }

  async function handleSendToWeek() {
    if (items.length === 0) {
      onToast("Nenhum gasto anotado ainda.", true);
      return;
    }
    onApplyToDraft(totalsByCategory, items.length);
    setItems([]);
    onPendingChange(0);
    try {
      localStorage.setItem(storageKey, JSON.stringify([]));
    } catch {}
    try {
      await supabase.from("quick_expenses").delete().eq("user_id", userId);
    } catch {}
  }

  if (loading) {
    return <p className="p-6 text-sm text-zinc-400">Carregando anotações...</p>;
  }

  return (
    <div className="space-y-4 pb-40 text-zinc-100">
      {/* HEADER / RESUMO RÁPIDO (DARK + ESMERALDA) */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-[#09090b] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
        <div className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-emerald-950/60 via-transparent to-zinc-950/90" />

        <div className="relative z-10 flex items-center justify-between border-b border-emerald-500/20 pb-3">
          <div>
            <span className="inline-flex items-center rounded-full border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              Anotar Gastos
            </span>
            <p className="mt-1.5 text-xs text-zinc-400">
              Seu gasto real:{" "}
              <strong className="tabular-nums text-emerald-300">{formatNzd(myRealTotal)}</strong> ·{" "}
              {monthLabel}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-[#0f1211] px-3 py-1.5 text-right">
            <p className="text-[10px] uppercase tracking-wider text-zinc-400">Itens</p>
            <p className="text-base font-black tabular-nums text-white">{items.length}</p>
          </div>
        </div>

        <div className="relative z-10 mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CATEGORIES.map((cat) => {
            const val = totalsByCategory[cat.key] ?? 0;
            const lastVal = lastWeekTotals[cat.key] ?? 0;
            const isSelected = selectedCategory === cat.key;
            const exceeded = lastVal > 0 && val > lastVal;

            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition ${
                  isSelected
                    ? `${cat.border} ${cat.bg} ring-1 ${cat.ring}`
                    : "border-zinc-800 bg-[#0f1211] hover:border-zinc-700"
                }`}
              >
                <div className="min-w-0">
                  <p className={`truncate text-[11px] font-semibold ${cat.color}`}>{cat.short}</p>
                  <p className="text-xs font-bold tabular-nums text-zinc-100">{formatNzd(val)}</p>
                  {exceeded && (
                    <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-semibold text-amber-300">
                      <AlertTriangle className="h-2.5 w-2.5" />+ que últ. sem.
                    </span>
                  )}
                </div>
                <cat.Icon className={`h-4 w-4 shrink-0 ${cat.color}`} />
              </button>
            );
          })}
        </div>
      </section>

      {/* FORMULÁRIO DE NOVO GASTO */}
      <section className="rounded-3xl border border-zinc-800 bg-[#0f1211] p-4 shadow-sm sm:p-5">
        <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Novo gasto · <span className="text-emerald-300">{CAT_MAP[selectedCategory].label}</span>
        </h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label className="mb-1 block text-[11px] font-medium text-zinc-400">Valor (NZD)</label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value.replace(/[^0-9.,-]/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAdd();
              }}
              className="w-full rounded-xl border border-zinc-800 bg-[#09090b] px-3 py-2 text-right text-base font-black tabular-nums text-white placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-8">
            <label className="mb-1 block text-[11px] font-medium text-zinc-400">
              Descrição (opcional)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Ex.: Pak'nSave, Gull, camping..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAdd();
                }}
                className="w-full rounded-xl border border-zinc-800 bg-[#09090b] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAdd}
                className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500 px-4 text-xs font-bold text-[#09090b] transition hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" />
                Adicionar
              </button>
            </div>
          </div>
        </div>

        {/* DIVISÃO DE GRUPO (REVOLUT / COMPENSAÇÃO) */}
        <div className="mt-4 rounded-2xl border border-emerald-500/20 bg-[#09090b]/80 p-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
              <Users className="h-4 w-4 text-emerald-400" />
              Dividir com amigos
            </span>
            <button
              type="button"
              onClick={() => setSplitGroup((p) => !p)}
              aria-pressed={splitGroup}
              className={`relative h-6 w-11 rounded-full border transition ${
                splitGroup
                  ? "border-emerald-400/40 bg-emerald-500"
                  : "border-zinc-700 bg-zinc-800"
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full transition-all ${
                  splitGroup ? "left-[22px] bg-[#09090b]" : "left-0.5 bg-zinc-300"
                }`}
              />
            </button>
          </div>

          {splitGroup && (
            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Quem pagou?</label>
                <select
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-[#0f1211] px-3 py-1.5 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.id === userId ? "(Você)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Participantes</label>
                <div className="flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const active = splitIds.includes(m.id) || m.id === paidBy;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={m.id === paidBy}
                        onClick={() => toggleSplitId(m.id)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          active
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "border-zinc-800 bg-[#0f1211] text-zinc-500"
                        }`}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* LISTA DE LANÇAMENTOS */}
      <section className="rounded-3xl border border-zinc-800 bg-[#0f1211] p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Anotados nesta semana ({items.length})
          </h3>
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-[11px] text-zinc-400 underline decoration-zinc-700 underline-offset-2 hover:text-rose-400"
            >
              Limpar tudo
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-800 bg-[#09090b]/60 px-4 py-6 text-center text-xs text-zinc-500">
            Nenhum gasto anotado ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((it) => {
              const cat = CAT_MAP[it.category] ?? CAT_MAP.contingencies;
              const participants = it.split_with.length
                ? Array.from(new Set([it.paid_by, ...it.split_with]))
                : [it.paid_by];
              const myPart = participants.includes(userId)
                ? Number(it.amount) / participants.length
                : 0;

              return (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-[#09090b] px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${cat.border} ${cat.bg} ${cat.color}`}
                    >
                      <cat.Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">
                        {it.description}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {cat.short}
                        {it.split_with.length > 0 ? ` · dividido (${participants.length}x)` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-white">
                        {formatNzd(it.amount)}
                      </p>
                      {it.split_with.length > 0 && (
                        <p className="text-[10px] tabular-nums text-emerald-300">
                          sua parte: {formatNzd(myPart)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(it.id)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-[#0f1211] text-zinc-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400"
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

      {items.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-30 flex justify-center px-3">
          <button
            type="button"
            onClick={handleSendToWeek}
            className="pointer-events-auto flex h-11 w-full max-w-[460px] items-center justify-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500 px-4 text-xs font-bold text-[#09090b] shadow-[0_10px_28px_rgba(16,185,129,0.3)] transition hover:bg-emerald-400"
          >
            <Check className="h-4 w-4" />
            Lançar nos Gastos Semanais ({formatNzd(myRealTotal)}) · {monthLabel}
          </button>
        </div>
      )}
    </div>
  );
}