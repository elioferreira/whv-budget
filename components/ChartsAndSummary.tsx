"use client";

import { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import {
  Trash2,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  BarChart3,
} from "lucide-react";
import type { MonthRow } from "@/types/budget";

const numberBR = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatNzd = (value: number) => `$${numberBR.format(Number(value) || 0)}`;
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="min-w-[155px] max-w-[220px] rounded-xl border border-zinc-700 bg-zinc-900/95 p-3 text-xs text-zinc-100 shadow-2xl backdrop-blur-md">
      <p className="mb-2 border-b border-zinc-800 pb-1.5 font-bold text-zinc-200">
        {label}
      </p>
      <div className="space-y-1.5">
        {payload.map((item) => (
          <div key={String(item.name)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-zinc-400">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.name}
            </span>
            <span
              className={`font-semibold tabular-nums ${
                item.name === "Sal. Líquido" || item.name === "Acumulado"
                  ? "text-sky-300"
                  : item.name === "Total Gastos"
                  ? "text-red-300"
                  : "text-emerald-300"
              }`}
            >
              {formatNzd(Number(item.value))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const CAT_COLORS: Record<string, string> = {
  fuel: "#fb923c",
  camping: "#fbbf24",
  food: "#5eead4",
  internet: "#38bdf8",
  leisure: "#a78bfa",
  contingencies: "#a1a1aa",
};

const CAT_LABELS: Record<string, string> = {
  fuel: "Combustível",
  camping: "Campings",
  food: "Alimentação",
  internet: "Internet",
  leisure: "Lazer",
  contingencies: "Imprevistos",
};

type Props = {
  rows: MonthRow[];
  selectedMonth: string;
  onSelectMonth: (month: string) => void;
  onRequestDeleteMonth: (month: string) => void;
  exchangeRate: number;
  goalNzd?: number;
};

export default function ChartsAndSummary({
  rows,
  selectedMonth,
  onSelectMonth,
  onRequestDeleteMonth,
  exchangeRate,
  goalNzd = 0,
}: Props) {
  const [chartMode, setChartMode] = useState<"bars" | "area">("bars");

  const totals = useMemo(() => {
    const totalNet = rows.reduce((s, r) => s + r.net, 0);
    const totalExpenses = rows.reduce((s, r) => s + r.totalExpenses, 0);
    const totalSavings = rows.at(-1)?.accumulated ?? 0;
    return { totalNet, totalExpenses, totalSavings };
  }, [rows]);

  const categoryData = useMemo(() => {
    const t = {
      fuel: 0,
      camping: 0,
      food: 0,
      internet: 0,
      leisure: 0,
      contingencies: 0,
    };
    rows.forEach((r) => {
      t.fuel += r.fuel;
      t.camping += r.camping;
      t.food += r.food;
      t.internet += r.internet;
      t.leisure += r.leisure;
      t.contingencies += r.contingencies;
    });
    const total = Object.values(t).reduce((a, b) => a + b, 0);
    return (Object.keys(t) as Array<keyof typeof t>)
      .map((key) => ({
        key,
        name: CAT_LABELS[key],
        value: t[key],
        color: CAT_COLORS[key],
        pct: total > 0 ? (t[key] / total) * 100 : 0,
      }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [rows]);

  const barData = useMemo(
    () =>
      rows.map((r) => ({
        name: r.label,
        "Sal. Líquido": Number(r.net.toFixed(2)),
        "Total Gastos": Number(r.totalExpenses.toFixed(2)),
        Economias: Number(r.savings.toFixed(2)),
      })),
    [rows]
  );

  const areaData = useMemo(
    () =>
      rows.map((r) => ({
        name: r.label,
        Acumulado: Number(r.accumulated.toFixed(2)),
      })),
    [rows]
  );

  return (
    <div className="space-y-4 pb-4">
      {/* 3 KPIs COMPACTOS NA MESMA LINHA */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-sky-500/25 bg-sky-950/30 p-2.5 sm:p-3">
          <div className="flex items-center gap-1">
            <TrendingUp className="h-3 w-3 text-sky-300 sm:h-3.5 sm:w-3.5" />
            <p className="text-[9px] font-bold uppercase tracking-wider text-sky-300/80">
              Líquido
            </p>
          </div>
          <p className="mt-1.5 whitespace-nowrap text-[11px] font-black tabular-nums text-sky-300 sm:text-base">
            {formatNzd(totals.totalNet)}
          </p>
          <p className="text-[9px] text-sky-200/60">13 meses</p>
        </div>

        <div className="rounded-2xl border border-red-500/25 bg-red-950/30 p-2.5 sm:p-3">
          <div className="flex items-center gap-1">
            <TrendingDown className="h-3 w-3 text-red-300 sm:h-3.5 sm:w-3.5" />
            <p className="text-[9px] font-bold uppercase tracking-wider text-red-300/80">
              Gastos
            </p>
          </div>
          <p className="mt-1.5 whitespace-nowrap text-[11px] font-black tabular-nums text-red-300 sm:text-base">
            {formatNzd(totals.totalExpenses)}
          </p>
          <p className="text-[9px] text-red-200/60">13 meses</p>
        </div>

        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/30 p-2.5 sm:p-3">
          <div className="flex items-center gap-1">
            <PiggyBank className="h-3 w-3 text-emerald-300 sm:h-3.5 sm:w-3.5" />
            <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-300/80">
              Economia
            </p>
          </div>
          <p className="mt-1.5 whitespace-nowrap text-[11px] font-black tabular-nums text-emerald-300 sm:text-base">
            {formatNzd(totals.totalSavings)}
          </p>
          <p className="whitespace-nowrap text-[9px] text-emerald-200/60">
            {brl.format(totals.totalSavings * exchangeRate)}
          </p>
        </div>
      </div>

      {/* GRÁFICO PRINCIPAL */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-zinc-100">FINANCEIRO WHV</h2>

          <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950/70 p-1">
            <button
              type="button"
              onClick={() => setChartMode("bars")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                chartMode === "bars"
                  ? "bg-zinc-800 text-sky-300 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Mensal
            </button>
            <button
              type="button"
              onClick={() => setChartMode("area")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                chartMode === "area"
                  ? "bg-zinc-800 text-sky-300 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Acumulado
            </button>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === "bars" ? (
              <BarChart data={barData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" opacity={0.5} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: "#a1a1aa" }}
                  interval="preserveStartEnd"
                  axisLine={{ stroke: "#3f3f46" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "#a1a1aa" }}
                  tickFormatter={(v) => `$${Number(v).toFixed(0)}`}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: "rgba(255, 255, 255, 0.05)" }}
                  wrapperStyle={{ outline: "none", zIndex: 50 }}
                />
                <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                <Bar dataKey="Sal. Líquido" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Total Gastos" fill="#f87171" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Economias" fill="#34d399" radius={[4, 4, 0, 0]} />
              </BarChart>
            ) : (
              <AreaChart data={areaData}>
                <defs>
                  <linearGradient id="acumGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" opacity={0.5} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: "#a1a1aa" }}
                  interval="preserveStartEnd"
                  axisLine={{ stroke: "#3f3f46" }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "#a1a1aa" }}
                  tickFormatter={(v) => `$${Number(v).toFixed(0)}`}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  wrapperStyle={{ outline: "none", zIndex: 50 }}
                />
                {goalNzd > 0 && (
                  <ReferenceLine
                    y={goalNzd}
                    stroke="#a1a1aa"
                    strokeDasharray="4 4"
                    label={{
                      value: "Meta",
                      position: "insideTopRight",
                      fill: "#a1a1aa",
                      fontSize: 10,
                    }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="Acumulado"
                  stroke="#38bdf8"
                  strokeWidth={2.5}
                  fill="url(#acumGrad)"
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      </section>

      {/* DONUT POR CATEGORIA */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-zinc-100">
            Gastos por categoria
          </h2>
          <span className="rounded-full border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[10px] font-semibold text-zinc-300">
            Total {formatNzd(totals.totalExpenses)}
          </span>
        </div>

        {categoryData.length === 0 ? (
          <p className="rounded-xl border border-dashed border-zinc-800 px-4 py-8 text-center text-xs text-zinc-500">
            Nenhum gasto registrado ainda.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {categoryData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v) => formatNzd(Number(v))}
                    contentStyle={{
                      backgroundColor: "rgba(24,24,27,0.95)",
                      border: "1px solid #3f3f46",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-col justify-center space-y-2">
              {categoryData.map((cat) => (
                <div
                  key={cat.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 text-zinc-300">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    {cat.name}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="whitespace-nowrap font-semibold tabular-nums text-zinc-100">
                      {formatNzd(cat.value)}
                    </span>
                    <span className="w-10 text-right tabular-nums text-zinc-500">
                      {cat.pct.toFixed(0)}%
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* RESUMO MENSAL */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-100">
            Resumo Mensal (SET/27 → SET/28)
          </h2>
        </div>

        {/* MOBILE */}
        <div className="space-y-2.5 md:hidden">
          {rows.map((r) => {
            const isSelected = selectedMonth === r.month;
            return (
              <div
                key={r.month}
                onClick={() => onSelectMonth(r.month)}
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  isSelected
                    ? "border-sky-500/50 bg-sky-950/40"
                    : "border-zinc-800 bg-zinc-950/50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-zinc-100">
                      {r.label}
                    </span>
                    <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                      {r.weeks} sem.
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequestDeleteMonth(r.month);
                    }}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700/70 bg-zinc-900/60 text-zinc-400 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
                    aria-label={`Apagar ${r.label}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-[10px] text-zinc-500">Líquido</p>
                    <p className="mt-0.5 whitespace-nowrap text-xs font-bold tabular-nums text-sky-400">
                      {formatNzd(r.net)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-500">Gastos</p>
                    <p className="mt-0.5 whitespace-nowrap text-xs font-bold tabular-nums text-red-400">
                      {formatNzd(r.totalExpenses)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-500">Economia</p>
                    <p className="mt-0.5 whitespace-nowrap text-xs font-bold tabular-nums text-emerald-400">
                      {formatNzd(r.savings)}
                    </p>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between border-t border-zinc-800/70 pt-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Acumulado
                  </span>
                  <span className="whitespace-nowrap text-xs font-bold tabular-nums text-zinc-200">
                    {formatNzd(r.accumulated)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* DESKTOP */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-[10px] uppercase tracking-wider text-zinc-500">
                <th className="py-2 text-left font-semibold">Mês</th>
                <th className="py-2 text-right font-semibold">Sem.</th>
                <th className="py-2 text-right font-semibold">Líquido</th>
                <th className="py-2 text-right font-semibold">Gastos</th>
                <th className="py-2 text-right font-semibold">Economia</th>
                <th className="py-2 text-right font-semibold">Acumulado</th>
                <th className="py-2 text-right font-semibold"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isSelected = selectedMonth === r.month;
                return (
                  <tr
                    key={r.month}
                    onClick={() => onSelectMonth(r.month)}
                    className={`cursor-pointer border-b border-zinc-800/50 transition ${
                      isSelected
                        ? "bg-sky-950/30"
                        : "hover:bg-zinc-800/30"
                    }`}
                  >
                    <td className="py-2.5 font-semibold text-zinc-100">
                      {r.label}
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-zinc-400">
                      {r.weeks}
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-sky-400">
                      {formatNzd(r.net)}
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-red-400">
                      {formatNzd(r.totalExpenses)}
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-emerald-400">
                      {formatNzd(r.savings)}
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-zinc-200">
                      {formatNzd(r.accumulated)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRequestDeleteMonth(r.month);
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700/70 bg-zinc-900/60 text-zinc-400 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
                        aria-label={`Apagar ${r.label}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}