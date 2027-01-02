"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Trash2,
  Pencil,
  X,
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
import { parseNumber } from "@/lib/number";
import { todayIsoLocal } from "@/lib/date";
import { syncWrite } from "@/lib/sync";
import { memberDisplayName } from "@/lib/members";
import type { GroupMember, QuickCategoryKey, QuickExpenseItem } from "@/types/budget";

const CATEGORIES: {
  key: QuickCategoryKey;
  label: string;
  color: string;
  activeBg: string;
  activeBorder: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: "fuel",
    label: "Combustível",
    color: "text-orange-400",
    activeBg: "bg-orange-500/15",
    activeBorder: "border-orange-400/50",
    Icon: Fuel,
  },
  {
    key: "camping",
    label: "Campings",
    color: "text-amber-400",
    activeBg: "bg-amber-500/15",
    activeBorder: "border-amber-400/50",
    Icon: Tent,
  },
  {
    key: "food",
    label: "Alimentação",
    color: "text-teal-300",
    activeBg: "bg-teal-500/15",
    activeBorder: "border-teal-400/50",
    Icon: ShoppingCart,
  },
  {
    key: "internet",
    label: "Internet",
    color: "text-sky-400",
    activeBg: "bg-sky-500/15",
    activeBorder: "border-sky-400/50",
    Icon: Wifi,
  },
  {
    key: "leisure",
    label: "Lazer",
    color: "text-violet-400",
    activeBg: "bg-violet-500/15",
    activeBorder: "border-violet-400/50",
    Icon: Sparkles,
  },
  {
    key: "contingencies",
    label: "Imprevistos",
    color: "text-zinc-300",
    activeBg: "bg-zinc-500/15",
    activeBorder: "border-zinc-400/40",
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
const formatNzd = (v: number) => `NZ$ ${numberBR.format(Number(v) || 0)}`;

type Props = {
  userId: string;
  members: GroupMember[];
  monthLabel: string;
  lastWeekTotals: Record<QuickCategoryKey, number>;
  onApplyToDraft: (totals: Record<QuickCategoryKey, number>, count: number) => void;
  onPendingChange: (count: number) => void;
  onToast: (text: string, isError?: boolean) => void;
  onExpensesChanged?: () => void;
  initialSplitOpen?: boolean;
  autoApplyPending?: boolean;
};

export default function QuickExpenseLogger({
  userId,
  members,
  monthLabel,
  lastWeekTotals,
  onApplyToDraft,
  onPendingChange,
  onToast,
  onExpensesChanged,
  initialSplitOpen = false,
  autoApplyPending = false,
}: Props) {
  const supabase = createClient();

  const [items, setItems] = useState<QuickExpenseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<QuickCategoryKey>("food");
  const [amountText, setAmountText] = useState("");
  const [description, setDescription] = useState("");

  const [splitGroup, setSplitGroup] = useState(initialSplitOpen);
  const [paidBy, setPaidBy] = useState(userId);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [syncTick, setSyncTick] = useState(0);
  const autoAppliedRef = useRef(false);

  const storageKey = `whv:quick:${userId}`;

  useEffect(() => {
    setPaidBy(userId);
  }, [userId]);

  useEffect(() => {
    if (initialSplitOpen) setSplitGroup(true);
  }, [initialSplitOpen]);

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
          localItems = parsed
            .filter((it) => !it.week_processed)
            .map((it) => ({
              id: String(it.id ?? crypto.randomUUID()),
              user_id: String(it.user_id ?? userId),
              category: (it.category in CAT_MAP ? it.category : "food") as QuickCategoryKey,
              description: String(it.description ?? ""),
              amount: Number(it.amount ?? 0),
              paid_by: String(it.paid_by ?? userId),
              split_with: Array.isArray(it.split_with) ? it.split_with.map(String) : [],
              expense_date: String(it.expense_date ?? todayIsoLocal()),
              settled: Boolean(it.settled),
              settled_with: Array.isArray(it.settled_with) ? it.settled_with.map(String) : [],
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

        const dbItems: QuickExpenseItem[] = data
          .filter((r) => !r.week_processed)
          .map((r) => ({
            id: String(r.id),
            user_id: String(r.user_id),
            category: (r.category in CAT_MAP ? r.category : "food") as QuickCategoryKey,
            description: String(r.description ?? ""),
            amount: Number(r.amount ?? 0),
            paid_by: String(r.paid_by ?? r.user_id),
            split_with: Array.isArray(r.split_with) ? r.split_with.map(String) : [],
            expense_date: String(r.expense_date ?? todayIsoLocal()),
            settled: Boolean(r.settled),
            settled_with: Array.isArray(r.settled_with) ? r.settled_with.map(String) : [],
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
  }, [userId, syncTick]);

  // Anotações criadas em outro aparelho aparecem aqui sozinhas.
  useEffect(() => {
    const channel = supabase
      .channel(`whv-quick-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "quick_expenses" },
        () => setSyncTick((t) => t + 1),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (!autoApplyPending || loading || autoAppliedRef.current) return;
    autoAppliedRef.current = true;
    if (items.length > 0) void handleSendToWeek();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoApplyPending, loading, items.length]);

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
      description: description.trim() || CAT_MAP[selectedCategory].label,
      amount,
      paid_by: splitGroup ? paidBy : userId,
      split_with: finalParticipants,
      expense_date: todayIsoLocal(),
      settled: false,
      settled_with: [],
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

    const res = await syncWrite(supabase, userId, {
      kind: "insert",
      table: "quick_expenses",
      payload: {
        id: newItem.id,
        user_id: userId,
        category: newItem.category,
        description: newItem.description,
        amount: newItem.amount,
        paid_by: newItem.paid_by,
        split_with: newItem.split_with,
        expense_date: newItem.expense_date,
        settled: false,
        week_processed: false,
        created_at: newItem.created_at,
      },
    });

    if (!res.ok) {
      onToast(`Erro ao salvar no banco: ${res.error}`, true);
    } else if (res.queued) {
      onToast("Sem internet: gasto salvo no aparelho, será sincronizado.");
      onExpensesChanged?.();
    } else {
      onExpensesChanged?.();
    }
  }

  function resetForm() {
    setEditingId(null);
    setSelectedCategory("food");
    setAmountText("");
    setDescription("");
    setSplitGroup(false);
    setPaidBy(userId);
    setExcludedIds([]);
  }

  function startEdit(it: QuickExpenseItem) {
    setEditingId(it.id);
    setSelectedCategory(it.category);
    setAmountText(Number(it.amount).toFixed(2).replace(".", ","));
    setDescription(it.description === CAT_MAP[it.category].label ? "" : it.description);
    const isSplit = it.split_with.length > 0;
    setSplitGroup(isSplit);
    setPaidBy(it.paid_by);
    const parts = Array.from(new Set([it.paid_by, ...it.split_with]));
    setExcludedIds(members.filter((m) => !parts.includes(m.id)).map((m) => m.id));
    try {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {}
  }

  async function handleSaveEdit() {
    if (!editingId) return;
    const amount = parseNumber(amountText);
    if (amount <= 0) {
      onToast("Digite um valor maior que zero.", true);
      return;
    }
    const original = items.find((it) => it.id === editingId);
    if (!original) {
      resetForm();
      return;
    }

    const finalParticipants = splitGroup ? participants : [];
    const updated: QuickExpenseItem = {
      ...original,
      category: selectedCategory,
      description: description.trim() || CAT_MAP[selectedCategory].label,
      amount,
      paid_by: splitGroup ? paidBy : userId,
      split_with: finalParticipants,
      settled: finalParticipants.length === 0 ? original.settled : original.settled,
      settled_with: (original.settled_with ?? []).filter((id) => finalParticipants.includes(id)),
    };

    const next = items.map((it) => (it.id === editingId ? updated : it));
    setItems(next);
    onPendingChange(next.length);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
    resetForm();

    const res = await syncWrite(supabase, userId, {
      kind: "update",
      table: "quick_expenses",
      payload: {
        category: updated.category,
        description: updated.description,
        amount: updated.amount,
        paid_by: updated.paid_by,
        split_with: updated.split_with,
        settled: updated.settled,
        settled_with: updated.settled_with ?? [],
      },
      match: { id: updated.id },
    });

    if (!res.ok) onToast(`Erro ao salvar no banco: ${res.error}`, true);
    else if (res.queued) onToast("Sem internet: alteração salva no aparelho, será sincronizada.");
    else onToast("Gasto atualizado.");
    onExpensesChanged?.();
  }

  async function handleSubmit() {
    if (editingId) await handleSaveEdit();
    else await handleAdd();
  }

  async function handleDeleteItem(id: string) {
    if (editingId === id) resetForm();
    const next = items.filter((it) => it.id !== id);
    setItems(next);
    onPendingChange(next.length);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
    const res = await syncWrite(supabase, userId, {
      kind: "delete",
      table: "quick_expenses",
      match: { id },
    });
    if (res.ok) onExpensesChanged?.();
  }

  async function handleClearAll() {
    setConfirmClear(false);
    if (items.length === 0) return;
    resetForm();
    setItems([]);
    onPendingChange(0);
    try {
      localStorage.setItem(storageKey, JSON.stringify([]));
    } catch {}
    await syncWrite(supabase, userId, {
      kind: "delete",
      table: "quick_expenses",
      match: { user_id: userId, week_processed: false },
    });
    onExpensesChanged?.();
    onToast("Anotações limpas.");
  }

  async function handleSendToWeek() {
    if (items.length === 0) {
      onToast("Nenhum gasto anotado ainda.", true);
      return;
    }

    onApplyToDraft(totalsByCategory, items.length);

    for (const it of items) {
      if (it.split_with.length > 0) {
        await syncWrite(supabase, userId, {
          kind: "update",
          table: "quick_expenses",
          payload: { week_processed: true },
          match: { id: it.id },
        });
      } else {
        await syncWrite(supabase, userId, {
          kind: "delete",
          table: "quick_expenses",
          match: { id: it.id },
        });
      }
    }

    setItems([]);
    onPendingChange(0);
    try {
      localStorage.setItem(storageKey, JSON.stringify([]));
    } catch {}
    onExpensesChanged?.();
  }

  if (loading) return <p className="p-6 text-sm text-zinc-500">Carregando anotações...</p>;

  return (
    <div className="space-y-4 pb-28">
      {/* CARD ÚNICO TEAL ANOTAR */}
      <section className="rounded-2xl border border-teal-500/30 bg-gradient-to-b from-teal-950/40 to-zinc-900/90 p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-400">
              Anotar Gastos
            </p>
            <p className="mt-1 text-xs text-zinc-300">
              {monthLabel}:{" "}
              <span className="font-bold text-white">{formatNzd(myRealTotal)}</span>
            </p>
          </div>
          <div className="rounded-full border border-zinc-800 bg-zinc-950/80 px-3 py-1 text-[11px] font-semibold text-zinc-300">
            {items.length} itens
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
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
                className={`flex min-h-[84px] flex-col items-start justify-between gap-2 rounded-xl border p-3 text-left transition ${
                  isSelected
                    ? `${cat.activeBorder} ${cat.activeBg} text-white`
                    : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:bg-zinc-900"
                }`}
              >
                <cat.Icon
                  className={`h-5 w-5 ${
                    isSelected ? cat.color : "text-zinc-400"
                  }`}
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{cat.label}</p>
                  {exceeded && (
                    <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-semibold text-amber-400">
                      <AlertTriangle className="h-2.5 w-2.5" />
                      acima da última semana
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* NOVO GASTO */}
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-zinc-300">
              {editingId ? "Editando gasto" : "Novo gasto"} ·{" "}
              <span className={`font-semibold ${CAT_MAP[selectedCategory].color}`}>
                {CAT_MAP[selectedCategory].label}
              </span>
            </p>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-[11px] text-zinc-400 underline decoration-zinc-600 underline-offset-2 hover:text-zinc-200"
              >
                Cancelar edição
              </button>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between rounded-xl border border-teal-500/40 bg-zinc-950 px-4 py-3 focus-within:border-teal-400">
            <span className="text-sm font-bold text-white">NZ$</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value.replace(/[^0-9.,-]/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSubmit();
              }}
              className="w-full bg-transparent text-right text-xl font-bold tabular-nums text-zinc-300 placeholder:text-zinc-600 focus:text-white focus:outline-none"
            />
          </div>

          <input
            type="text"
            placeholder="Descrição: (opcional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleSubmit();
            }}
            className="mt-2.5 w-full rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
          />

          {/* DIVIDIR COM AMIGOS */}
          <div className="mt-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <Users className="h-4 w-4 text-teal-400" />
                Dividir com amigos
              </span>
              <button
                type="button"
                onClick={() => setSplitGroup((p) => !p)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                  splitGroup ? "bg-teal-500" : "bg-zinc-700"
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
              <div className="mt-4 space-y-4 border-t border-zinc-800 pt-4">
                {members.length < 2 && (
                  <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
                    Perfis do grupo não carregados. Verifique o RLS de <code>profiles</code>.
                  </p>
                )}

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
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
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? "border-teal-400/60 bg-teal-500/20 text-teal-200"
                              : "border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {memberDisplayName(m)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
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
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            included
                              ? "border-teal-400/50 bg-teal-500/15 text-teal-200"
                              : "border-zinc-700 bg-zinc-950 text-zinc-500 line-through"
                          } ${isPayer ? "cursor-default opacity-90" : ""}`}
                        >
                          {included && <Check className="h-3 w-3" />}
                          {memberDisplayName(m)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {parsedAmount > 0 && (
                  <div className="flex items-center justify-between rounded-xl border border-teal-500/30 bg-zinc-950/70 px-3.5 py-2.5 text-xs">
                    <span className="flex items-center gap-1.5 text-zinc-400">
                      <Wallet className="h-3.5 w-3.5 text-teal-400" />
                      {formatNzd(parsedAmount)} ÷ {participants.length}
                    </span>
                    <span className="font-bold text-teal-200">
                      {formatNzd(perPersonPreview)} cada
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-3 flex gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-3 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
              >
                <X className="h-4 w-4" />
                Cancelar
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSubmit()}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-3 text-xs font-bold transition ${
                editingId
                  ? "border-teal-400/40 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25"
                  : "border-teal-400/40 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25"
              }`}
            >
              {editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {editingId ? "Salvar alterações" : "Adicionar gasto"}
            </button>
          </div>
        </div>
      </section>

      {/* LISTA */}
      <section className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Anotados nesta semana ({items.length})
          </h3>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="text-[11px] text-zinc-500 underline decoration-zinc-600 underline-offset-2 hover:text-red-400"
            >
              Limpar tudo
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <p className="px-2 py-5 text-center text-xs text-zinc-500">
            Nenhum gasto anotado nesta semana.
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((it) => {
              const cat = CAT_MAP[it.category] ?? CAT_MAP.contingencies;
              const parts = it.split_with.length
                ? Array.from(new Set([it.paid_by, ...it.split_with]))
                : [it.paid_by];
              const myPart = parts.includes(userId) ? Number(it.amount) / parts.length : 0;
              const payer = members.find((m) => m.id === it.paid_by);
              const paidByName = payer ? memberDisplayName(payer) : "Alguém";

              return (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 ${cat.color}`}
                    >
                      <cat.Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">
                        {it.description}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {cat.label}
                        {it.split_with.length > 0
                          ? ` · dividido (${parts.length}x) · pagou: ${paidByName}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-zinc-100">
                        {formatNzd(it.amount)}
                      </p>
                      {it.split_with.length > 0 && (
                        <p className="text-[10px] text-teal-300">
                          sua parte: {formatNzd(myPart)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label="Editar gasto"
                      onClick={() => startEdit(it)}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-xl border transition ${
                        editingId === it.id
                          ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                          : "border-zinc-800 bg-zinc-900 text-zinc-500 hover:border-teal-500/40 hover:bg-teal-500/10 hover:text-teal-300"
                      }`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Apagar gasto"
                      onClick={() => handleDeleteItem(it.id)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-500 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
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

      {confirmClear && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-red-500/40 bg-zinc-900 p-6 shadow-2xl">
            <span className="inline-flex items-center rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-300">
              Limpar anotações
            </span>
            <h3 className="mt-2 text-lg font-bold text-zinc-100">Apagar todos os gastos anotados?</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">
              {items.length === 1
                ? "1 gasto anotado será apagado."
                : `${items.length} gastos anotados serão apagados.`}{" "}
              Essa ação não pode ser desfeita.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="flex h-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleClearAll()}
                className="flex h-10 items-center justify-center rounded-xl bg-red-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-red-500"
              >
                Sim, limpar tudo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BOTÃO FÍSICO NO FINAL DA LISTA */}
      {items.length > 0 && (
        <button
          type="button"
          onClick={handleSendToWeek}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-teal-400/50 bg-teal-500/20 px-4 text-xs font-bold text-teal-100 shadow-sm transition hover:bg-teal-500/30"
        >
          <Check className="h-4 w-4" />
          Lançar nos Gastos Semanais ({formatNzd(myRealTotal)}) · {monthLabel}
        </button>
      )}
    </div>
  );
}