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
  Wallet,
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
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "fuel", label: "Combustível", short: "Comb.", color: "text-orange-600 dark:text-orange-400", bg: "bg-orange-500/15", border: "border-orange-500/30", Icon: Fuel },
  { key: "camping", label: "Campings / Estacionamento", short: "Camp.", color: "text-amber-600 dark:text-amber-400", bg: "bg-amber-500/15", border: "border-amber-500/30", Icon: Tent },
  { key: "food", label: "Alimentação", short: "Alim.", color: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/15", border: "border-emerald-500/30", Icon: ShoppingCart },
  { key: "internet", label: "Internet", short: "Internet", color: "text-sky-600 dark:text-sky-400", bg: "bg-sky-500/15", border: "border-sky-500/30", Icon: Wifi },
  { key: "leisure", label: "Lazer / Passeios", short: "Lazer", color: "text-violet-600 dark:text-violet-400", bg: "bg-violet-500/15", border: "border-violet-500/30", Icon: Sparkles },
  { key: "contingencies", label: "Van / Imprevistos", short: "Imprev.", color: "text-zinc-600 dark:text-zinc-300", bg: "bg-zinc-500/15", border: "border-zinc-500/30", Icon: Package },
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
  // Guarda quem foi DESMARCADO (por padrão todos os membros entram na divisão)
  const [excludedIds, setExcludedIds] = useState<string[]>([]);

  const storageKey = `whv:quick:${userId}`;

  useEffect(() => {
    // Se o usuário atual mudar, garante que ele está como pagador padrão
    setPaidBy(userId);
  }, [userId]);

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

  const participants = useMemo(() => {
    if (members.length === 0) return [userId];
    const list = members
      .filter((m) => !excludedIds.includes(m.id))
      .map((m) => m.id);
    if (!list.includes(paidBy)) list.push(paidBy);
    return Array.from(new Set(list));
  }, [members, excludedIds, paidBy, userId]);

  const totalsByCategory = useMemo(() => {
    const totals: Record<QuickCategoryKey, number> = {
      fuel: 0, camping: 0, food: 0, internet: 0, leisure: 0, contingencies: 0,
    };
    items.forEach((it) => {
      const total = Number(it.amount || 0);
      let myPart = total;
      if (it.split_with.length > 0) {
        const parts = Array.from(new Set([it.paid_by, ...it.split_with]));
        myPart = parts.includes(userId) ? total / parts.length : 0;
      }
      totals[it.category] = (totals[it.category] ?? 0) + myPart;
    });
    return totals;
  }, [items, userId]);

  const myRealTotal = useMemo(
    () => Object.values(totalsByCategory).reduce((a, b) => a + b, 0),
    [totalsByCategory]
  );

  const parsedAmount = parseNumber(amountText);
  const perPersonPreview =
    parsedAmount > 0 && splitGroup && participants.length > 0
      ? parsedAmount / participants.length
      : 0;

  function toggleExcluded(id: string) {
    setExcludedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleAdd() {
    const amount = parseNumber(amountText);
    if (amount <= 0) {
      onToast("Digite um valor maior que zero.", true);
      return;
    }

    const finalParticipants = splitGroup ? participants : [];

    const newItem: QuickExpenseItem = {
      id: crypto.randomUUID(),
      user_id: userId,
      category: selectedCategory,
      description: description.trim() || CAT_MAP[selectedCategory].short,
      amount,
      paid_by: splitGroup ? paidBy : userId,
      split_with: finalParticipants,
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

  if (loading) return <p className="p-6 text-sm text-zinc-500">Carregando anotações...</p>;

  return (
    <div className="space-y-5 pb-40">
      <section className="rounded-2xl border border-teal-500/30 bg-gradient-to-b from-teal-50 to-white p-5 shadow-sm dark:from-teal-950/50 dark:to-zinc-900/90">
        <div className="flex items-center justify-between border-b border-teal-500/30 pb-2.5">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
              Anotar Gastos da Semana
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              Seu gasto real: <strong>{formatNzd(myRealTotal)}</strong> · Enviar para {monthLabel}
            </p>
          </div>
          <div className="rounded-lg bg-teal-500/15 px-2.5 py-1 text-right">
            <p className="text-[10px] uppercase text-teal-700/80 dark:text-teal-300/80">Itens</p>
            <p className="text-base font-bold tabular-nums text-teal-800 dark:text-teal-200">
              {items.length}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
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
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                  isSelected
                    ? `${cat.border} ${cat.bg} ring-1 ring-sky-500/50`
                    : "border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/50 dark:hover:bg-zinc-900"
                }`}
              >
                <div className="min-w-0">
                  <p className={`truncate text-[11px] font-semibold ${cat.color}`}>
                    {cat.short}
                  </p>
                  <p className="text-xs font-bold tabular-nums text-zinc-800 dark:text-zinc-200">
                    {formatNzd(val)}
                  </p>
                  {exceeded && (
                    <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-semibold text-amber-500">
                      <AlertTriangle className="h-2.5 w-2.5" />
                      + que últ. semana
                    </span>
                  )}
                </div>
                <cat.Icon className={`h-4 w-4 shrink-0 ${cat.color}`} />
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/90 sm:p-5">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
          Novo gasto ({CAT_MAP[selectedCategory].label})
        </h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Valor (NZD)
            </label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value.replace(/[^0-9.,-]/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAdd();
              }}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-right text-base font-bold tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-sky-500 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950/70 dark:text-zinc-100 dark:placeholder:text-zinc-600"
            />
          </div>

          <div className="sm:col-span-8">
            <label className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Descrição (opcional)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Ex.: Mercado, gasolina, camping..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAdd();
                }}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-sky-500 focus:outline-none dark:border-zinc-700/80 dark:bg-zinc-950/70 dark:text-zinc-100 dark:placeholder:text-zinc-600"
              />
              <button
                type="button"
                onClick={handleAdd}
                className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-bold text-white shadow transition hover:bg-sky-500"
              >
                <Plus className="h-4 w-4" />
                Adicionar
              </button>
            </div>
          </div>
        </div>

        {/* DIVIDIR COM AMIGOS MELHORADO */}
        <div className="mt-4 rounded-2xl border border-sky-500/25 bg-sky-500/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-300">
                <Users className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-bold text-sky-900 dark:text-sky-100">
                  Dividir com amigos
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Compensação automática no acerto Revolut
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSplitGroup((p) => !p)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                splitGroup ? "bg-sky-500" : "bg-zinc-300 dark:bg-zinc-700"
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                  splitGroup ? "left-[22px]" : "left-0.5"
                }`}
              />
            </button>
          </div>

          {splitGroup && (
            <div className="mt-4 space-y-4">
              {/* Quem pagou? */}
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Quem pagou?
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const active = paidBy === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaidBy(m.id)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-sky-500 bg-sky-600 text-white shadow-sm"
                            : "border-zinc-300 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                        }`}
                      >
                        {m.name} {m.id === userId ? "(Você)" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Participantes */}
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Quem participou? ({participants.length}x)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const isPayer = m.id === paidBy;
                    const included = !excludedIds.includes(m.id) || isPayer;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={isPayer}
                        onClick={() => toggleExcluded(m.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          included
                            ? "border-sky-500/50 bg-sky-500/20 text-sky-800 dark:text-sky-200"
                            : "border-zinc-300 bg-white text-zinc-400 line-through dark:border-zinc-700 dark:bg-zinc-950"
                        } ${isPayer ? "cursor-default opacity-90" : ""}`}
                      >
                        {included && <Check className="h-3 w-3" />}
                        {m.name} {isPayer ? "(pagou)" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Prévia do cálculo */}
              {parsedAmount > 0 && (
                <div className="flex items-center justify-between rounded-xl border border-sky-500/20 bg-white/80 px-3.5 py-2.5 text-xs dark:bg-zinc-950/60">
                  <span className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                    <Wallet className="h-3.5 w-3.5 text-sky-500" />
                    {formatNzd(parsedAmount)} ÷ {participants.length}
                  </span>
                  <span className="font-bold text-sky-700 dark:text-sky-300">
                    {formatNzd(perPersonPreview)} cada
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/90 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
            Anotados nesta semana ({items.length})
          </h3>
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-[11px] text-zinc-500 underline decoration-zinc-400 underline-offset-2 hover:text-red-500 dark:text-zinc-400 dark:decoration-zinc-600 dark:hover:text-red-400"
            >
              Limpar tudo
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800">
            Nenhum gasto anotado ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((it) => {
              const cat = CAT_MAP[it.category] ?? CAT_MAP.contingencies;
              const parts = it.split_with.length
                ? Array.from(new Set([it.paid_by, ...it.split_with]))
                : [it.paid_by];
              const myPart = parts.includes(userId) ? Number(it.amount) / parts.length : 0;
              const paidByName =
                members.find((m) => m.id === it.paid_by)?.name ?? "Alguém";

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
                        {it.description}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {cat.short}
                        {it.split_with.length > 0
                          ? ` · dividido (${parts.length}x) · pagou: ${paidByName}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
                        {formatNzd(it.amount)}
                      </p>
                      {it.split_with.length > 0 && (
                        <p className="text-[10px] text-sky-600 dark:text-sky-300">
                          sua parte: {formatNzd(myPart)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(it.id)}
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

      {items.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+74px)] z-30 flex justify-center px-3 pointer-events-none">
          <button
            type="button"
            onClick={handleSendToWeek}
            className="pointer-events-auto flex h-11 w-full max-w-[460px] items-center justify-center gap-2 rounded-2xl border border-sky-400/50 bg-gradient-to-r from-sky-600 to-teal-600 px-4 text-xs font-bold text-white shadow-[0_8px_22px_rgba(14,165,233,0.45)] transition hover:brightness-110"
          >
            <Check className="h-4 w-4" />
            Lançar nos Gastos Semanais ({formatNzd(myRealTotal)}) · {monthLabel}
          </button>
        </div>
      )}
    </div>
  );
}