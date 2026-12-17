"use client";

import { useEffect, useMemo, useState } from "react";
import { Trash2, Plus, Check, ShoppingCart, Fuel, Tent, Wifi, Sparkles, Package } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export type QuickCategoryKey =
  | "fuel"
  | "camping"
  | "food"
  | "internet"
  | "leisure"
  | "contingencies";

type CategoryDef = {
  key: QuickCategoryKey;
  label: string;
  short: string;
  color: string;
  bg: string;
  border: string;
  Icon: React.ComponentType<{ className?: string }>;
};

const CATEGORIES: CategoryDef[] = [
  {
    key: "fuel",
    label: "Combustível",
    short: "Comb.",
    color: "text-orange-400",
    bg: "bg-orange-500/15",
    border: "border-orange-500/30",
    Icon: Fuel,
  },
  {
    key: "camping",
    label: "Campings / Estacionamento",
    short: "Camp.",
    color: "text-amber-400",
    bg: "bg-amber-500/15",
    border: "border-amber-500/30",
    Icon: Tent,
  },
  {
    key: "food",
    label: "Alimentação",
    short: "Alim.",
    color: "text-red-400",
    bg: "bg-red-500/15",
    border: "border-red-500/30",
    Icon: ShoppingCart,
  },
  {
    key: "internet",
    label: "Internet",
    short: "Internet",
    color: "text-blue-400",
    bg: "bg-blue-500/15",
    border: "border-blue-500/30",
    Icon: Wifi,
  },
  {
    key: "leisure",
    label: "Lazer / Passeios",
    short: "Lazer",
    color: "text-purple-400",
    bg: "bg-purple-500/15",
    border: "border-purple-500/30",
    Icon: Sparkles,
  },
  {
    key: "contingencies",
    label: "Imprevistos / Outros",
    short: "Imprev.",
    color: "text-zinc-300",
    bg: "bg-zinc-500/15",
    border: "border-zinc-500/30",
    Icon: Package,
  },
];

const CAT_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.key, c])) as Record<
  QuickCategoryKey,
  CategoryDef
>;

type QuickItem = {
  id: string;
  category: QuickCategoryKey;
  description: string;
  amount: number;
  created_at: string;
};

const numberBR = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatNzd = (value: number) => `$${numberBR.format(Number(value) || 0)}`;

function parseNumber(str: string): number {
  const cleaned = str.replace(",", ".").replace(/[^0-9.-]/g, "");
  const num = parseFloat(cleaned);
  return Number.isNaN(num) ? 0 : num;
}

function formatDisplay(num: number): string {
  return String(num).replace(".", ",");
}

type Props = {
  userId: string;
  monthLabel: string;
  onApplyToDraft: (totals: Record<QuickCategoryKey, number>, count: number) => void;
  onPendingChange: (count: number) => void;
  onToast: (text: string, isError?: boolean) => void;
};

export default function QuickExpenseLogger({
  userId,
  monthLabel,
  onApplyToDraft,
  onPendingChange,
  onToast,
}: Props) {
  const supabase = createClient();

  const [items, setItems] = useState<QuickItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<QuickCategoryKey>("food");
  const [amountText, setAmountText] = useState("");
  const [description, setDescription] = useState("");

  const storageKey = `whv:quick:${userId}`;

  // Carrega do localStorage e tenta sincronizar do Supabase
  useEffect(() => {
    let mounted = true;

    function applyItems(next: QuickItem[]) {
      if (!mounted) return;
      setItems(next);
      onPendingChange(next.length);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignora
      }
    }

    // 1. Local primeiro (rápido/offline)
    let localItems: QuickItem[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          localItems = parsed.map((it) => ({
            id: String(it.id ?? crypto.randomUUID()),
            category: (it.category in CAT_MAP ? it.category : "food") as QuickCategoryKey,
            description: String(it.description ?? ""),
            amount: Number(it.amount ?? 0),
            created_at: String(it.created_at ?? new Date().toISOString()),
          }));
        }
      }
    } catch {
      localItems = [];
    }

    applyItems(localItems);
    setLoading(false);

    // 2. Tenta buscar do Supabase (se a tabela quick_expenses existir)
    async function syncFromDb() {
      try {
        const { data, error } = await supabase
          .from("quick_expenses")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });

        if (error || !data) return;

        const dbItems: QuickItem[] = data.map((r) => ({
          id: String(r.id),
          category: (r.category in CAT_MAP ? r.category : "food") as QuickCategoryKey,
          description: String(r.description ?? ""),
          amount: Number(r.amount ?? 0),
          created_at: String(r.created_at ?? new Date().toISOString()),
        }));

        // Se o banco tem itens, usa eles; se banco estiver vazio mas local tiver, envia local pro banco
        if (dbItems.length > 0) {
          applyItems(dbItems);
        } else if (localItems.length > 0) {
          await supabase.from("quick_expenses").insert(
            localItems.map((it) => ({
              id: it.id,
              user_id: userId,
              category: it.category,
              description: it.description,
              amount: it.amount,
              created_at: it.created_at,
            }))
          );
        }
      } catch {
        // funciona só no local
      }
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
      totals[it.category] = (totals[it.category] ?? 0) + Number(it.amount || 0);
    });
    return totals;
  }, [items]);

  const grandTotal = useMemo(
    () => items.reduce((sum, it) => sum + Number(it.amount || 0), 0),
    [items]
  );

  async function handleAdd() {
    const amount = parseNumber(amountText);
    if (amount <= 0) {
      onToast("Digite um valor maior que zero.", true);
      return;
    }

    const newItem: QuickItem = {
      id: crypto.randomUUID(),
      category: selectedCategory,
      description: description.trim() || CAT_MAP[selectedCategory].short,
      amount,
      created_at: new Date().toISOString(),
    };

    const next = [newItem, ...items];
    setItems(next);
    onPendingChange(next.length);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignora
    }

    setAmountText("");
    setDescription("");

    // Tenta salvar no Supabase (silencioso se a tabela não existir)
    try {
      await supabase.from("quick_expenses").insert({
        id: newItem.id,
        user_id: userId,
        category: newItem.category,
        description: newItem.description,
        amount: newItem.amount,
        created_at: newItem.created_at,
      });
    } catch {
      // ignora
    }
  }

  async function handleDeleteItem(id: string) {
    const next = items.filter((it) => it.id !== id);
    setItems(next);
    onPendingChange(next.length);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignora
    }

    try {
      await supabase.from("quick_expenses").delete().eq("id", id).eq("user_id", userId);
    } catch {
      // ignora
    }
  }

  async function handleClearAll() {
    if (items.length === 0) return;
    setItems([]);
    onPendingChange(0);
    try {
      localStorage.setItem(storageKey, JSON.stringify([]));
    } catch {
      // ignora
    }
    try {
      await supabase.from("quick_expenses").delete().eq("user_id", userId);
    } catch {
      // ignora
    }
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
    } catch {
      // ignora
    }
    try {
      await supabase.from("quick_expenses").delete().eq("user_id", userId);
    } catch {
      // ignora
    }
  }

  if (loading) {
    return <p className="p-6 text-sm text-zinc-500">Carregando anotações...</p>;
  }

  return (
    <div className="space-y-5 pb-32">
      {/* CABEÇALHO DA FUNCIONALIDADE */}
      <section className="rounded-2xl border border-teal-500/30 bg-gradient-to-b from-teal-950/50 to-zinc-900/90 p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-teal-500/30 pb-2.5">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-teal-300">
              Anotar Gastos da Semana
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Anote cada compra durante a semana. Na hora de fechar, envie para {monthLabel}.
            </p>
          </div>
          <div className="rounded-lg bg-teal-500/15 px-2.5 py-1 text-right">
            <p className="text-[10px] uppercase text-teal-300/80">Total anotado</p>
            <p className="text-base font-bold tabular-nums text-teal-200">
              {formatNzd(grandTotal)}
            </p>
          </div>
        </div>

        {/* TOTAIS POR CATEGORIA */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CATEGORIES.map((cat) => {
            const val = totalsByCategory[cat.key] ?? 0;
            const isSelected = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                  isSelected
                    ? `${cat.border} ${cat.bg} ring-1 ring-teal-400/50`
                    : "border-zinc-800 bg-zinc-950/50 hover:bg-zinc-900"
                }`}
              >
                <div className="min-w-0">
                  <p className={`truncate text-[11px] font-semibold ${cat.color}`}>
                    {cat.short}
                  </p>
                  <p className="text-xs font-bold tabular-nums text-zinc-200">
                    {formatNzd(val)}
                  </p>
                </div>
                <cat.Icon className={`h-4 w-4 shrink-0 ${cat.color}`} />
              </button>
            );
          })}
        </div>
      </section>

      {/* FORM RÁPIDO DE ADIÇÃO */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4 shadow-sm sm:p-5">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-300">
          Novo gasto ({CAT_MAP[selectedCategory].label})
        </h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label className="mb-1 block text-[11px] font-medium text-zinc-400">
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
              className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950/70 px-3 py-2 text-right text-base font-bold tabular-nums text-zinc-100 placeholder:text-zinc-600 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-8">
            <label className="mb-1 block text-[11px] font-medium text-zinc-400">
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
                className="w-full rounded-lg border border-zinc-700/80 bg-zinc-950/70 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-teal-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAdd}
                className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-bold text-white shadow transition hover:bg-teal-500"
              >
                <Plus className="h-4 w-4" />
                Adicionar
              </button>
            </div>
          </div>
        </div>

        {/* Seletor de categoria por pills no mobile/desktop */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setSelectedCategory(cat.key)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                selectedCategory === cat.key
                  ? `${cat.border} ${cat.bg} ${cat.color}`
                  : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </section>

      {/* LISTA DE ITENS ANOTADOS */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
            Anotados nesta semana ({items.length})
          </h3>
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-[11px] text-zinc-400 underline decoration-zinc-600 underline-offset-2 hover:text-red-400"
            >
              Limpar tudo
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-800 px-4 py-6 text-center text-xs text-zinc-500">
            Nenhum gasto anotado ainda. Use o formulário acima para registrar suas compras da semana.
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((it) => {
              const cat = CAT_MAP[it.category] ?? CAT_MAP.contingencies;
              const dateObj = new Date(it.created_at);
              const dateLabel = Number.isNaN(dateObj.getTime())
                ? ""
                : dateObj.toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                  });

              return (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-zinc-950/50 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${cat.border} ${cat.bg} ${cat.color}`}
                    >
                      <cat.Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-100">
                        {it.description}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {cat.short}
                        {dateLabel ? ` · ${dateLabel}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-bold tabular-nums text-zinc-100">
                      {formatNzd(it.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(it.id)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-500 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
                      aria-label={`Remover ${it.description}`}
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

      {/* BOTÃO FIXO/PRINCIPAL PARA LANÇAR NA SEMANA */}
      {items.length > 0 && (
        <div className="sticky bottom-24 z-20 pt-1">
          <button
            type="button"
            onClick={handleSendToWeek}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-teal-400/60 bg-gradient-to-r from-teal-600 to-emerald-600 px-4 text-sm font-bold text-white shadow-[0_10px_25px_rgba(13,148,136,0.45)] transition hover:brightness-110"
          >
            <Check className="h-5 w-5" />
            Lançar nos Gastos Semanais ({formatNzd(grandTotal)}) · {monthLabel}
          </button>
        </div>
      )}
    </div>
  );
}