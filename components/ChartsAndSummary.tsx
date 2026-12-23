"use client";

import { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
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
}: Props) {
  const [chartMode, setChartMode] = useState<"bars" | "area">("bars");

  const totals = useMemo(() => {
    const totalNet = rows.reduce((s, r) => s + r.net, 0);
    const totalExpenses = rows.reduce((s, r) => s + r.totalExpenses, 0);
    const totalSavings = rows.at(-1)?.accumulated ?? 0;
    return { totalNet, totalExpenses, totalSavings };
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
      {/* CABEÇALHO — 3 CARDS PEQUENOS EM LINHA */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-sky-500/25 bg-sky-950/30 p-2.5">
          <div className="flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5 text-sky-300" />
            <p className="text-[9px] font-bold uppercase tracking-wider text-sky-300/80">
              Líquido
            </p>
          </div>
          <p className="mt-1.5 whitespace-nowrap text-xs font-black tabular-nums text-sky-300 sm:text-sm">
            {formatNzd(totals.totalNet)}
          </p>
        </div>

        <div className="rounded-2xl border border-red-500/25 bg-red-950/30 p-2.5">
          <div className="flex items-center gap-1">
            <TrendingDown className="h-3.5 w-3.5 text-red-300" />
            <p className="text-[9px] font-bold uppercase tracking-wider text-red-300/80">
              Gastos
            </p>
          </div>
          <p className="mt-1.5 whitespace-nowrap text-xs font-black tabular-nums text-red-300 sm:text-sm">
            {formatNzd(totals.totalExpenses)}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/30 p-2.5">
          <div className="flex items-center gap-1">
            <PiggyBank className="h-3.5 w-3.5 text-emerald-300" />
            <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-300/80">
              Economia
            </p>
          </div>
          <p className="mt-1.5 whitespace-nowrap text-xs font-black tabular-nums text-emerald-300 sm:text-sm">
            {formatNzd(totals.totalSavings)}
          </p>
          <p className="whitespace-nowrap text-[8.5px] text-emerald-200/60">
            {brl.format(totals.totalSavings * exchangeRate)}
          </p>
        </div>
      </div>

      {/* GRÁFICO PRINCIPAL */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-zinc-100">FINANCEIRO WHV</h2>

          <div
            className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-950/80 p-1"
            style={{ borderRadius: 9999 }}
          >
            <button
              type="button"
              onClick={() => setChartMode("bars")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                chartMode === "bars"
                  ? "bg-zinc-800 text-sky-300 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
              style={{ borderRadius: 9999 }}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Mensal
            </button>
            <button
              type="button"
              onClick={() => setChartMode("area")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                chartMode === "area"
                  ? "bg-zinc-800 text-sky-300 shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
              style={{ borderRadius: 9999 }}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Acumulado
            </button>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === "bars" ? (
              <BarChart
                data={barData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" opacity={0.5} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: "#a1a1aa" }}
                  tickMargin={8}
                  interval="preserveStartEnd"
                  axisLine={{ stroke: "#3f3f46" }}
                  tickLine={false}
                />
                <YAxis
                  width={44}
                  tick={{ fontSize: 10, fill: "#a1a1aa" }}
                  tickMargin={4}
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
              <AreaChart
                data={areaData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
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
                  tickMargin={8}
                  interval="preserveStartEnd"
                  axisLine={{ stroke: "#3f3f46" }}
                  tickLine={false}
                />
                <YAxis
                  width={44}
                  tick={{ fontSize: 10, fill: "#a1a1aa" }}
                  tickMargin={4}
                  tickFormatter={(v) => `$${Number(v).toFixed(0)}`}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  wrapperStyle={{ outline: "none", zIndex: 50 }}
                />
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

      {/* RESUMO MENSAL */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-100">
            Resumo Mensal (SET/27 → SET/28)
          </h2>
        </div>

        <div className="space-y-2.5 md:hidden">
          {rows.map((r) => {
            const isSelected = selectedMonth === r.month;
            return (
              <div
                key={r.month}
                onClick={() => onSelectMonth(r.month)}
                className={`rounded-xl border p-3 transition ${
                  isSelected
                    ? "border-sky-500/50 bg-sky-950/40"
                    : "border-zinc-800 bg-zinc-950/50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-zinc-100">{r.label}</span>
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

                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Líquido</span>
                    <span className="whitespace-nowrap font-semibold tabular-nums text-sky-300">
                      {formatNzd(r.net)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Gastos</span>
                    <span className="whitespace-nowrap font-semibold tabular-nums text-red-400">
                      {formatNzd(r.totalExpenses)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Economia</span>
                    <span
                      className={`whitespace-nowrap font-semibold tabular-nums ${
                        r.savings < 0 ? "text-red-400" : "text-emerald-400"
                      }`}
                    >
                      {formatNzd(r.savings)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Acum.</span>
                    <span className="whitespace-nowrap font-semibold tabular-nums text-zinc-200">
                      {formatNzd(r.accumulated)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-[11px] xl:text-xs">
            <thead>
              <tr className="border-b border-zinc-700 bg-zinc-800/80 text-[10px] uppercase text-zinc-300">
                <th className="px-1.5 py-2">Mês</th>
                <th className="px-1.5 py-2">Sem.</th>
                <th className="px-1.5 py-2">Bruto</th>
                <th className="px-1.5 py-2">Hol. Pay</th>
                <th className="px-1.5 py-2">Impostos</th>
                <th className="px-1.5 py-2">Líquido</th>
                <th className="px-1.5 py-2">Comb.</th>
                <th className="px-1.5 py-2">Camp.</th>
                <th className="px-1.5 py-2">Alim.</th>
                <th className="px-1.5 py-2">Internet</th>
                <th className="px-1.5 py-2">Lazer</th>
                <th className="px-1.5 py-2">Imprev.</th>
                <th className="px-1.5 py-2">Total Gastos</th>
                <th className="px-1.5 py-2">Economias</th>
                <th className="px-1.5 py-2">Acum.</th>
                <th className="px-1.5 py-2 text-right">Ação</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isSelected = selectedMonth === r.month;
                return (
                  <tr
                    key={r.month}
                    onClick={() => onSelectMonth(r.month)}
                    className={`cursor-pointer border-b border-zinc-800 transition hover:bg-zinc-800/50 ${
                      isSelected ? "bg-sky-950/40" : ""
                    }`}
                  >
                    <td className="px-1.5 py-2 font-semibold text-zinc-100">{r.label}</td>
                    <td className="px-1.5 py-2 font-medium text-zinc-100">{r.weeks}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.gross)}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.holidayPay)}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.tax)}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap font-medium text-zinc-100">{formatNzd(r.net)}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.fuel)}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.camping)}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.food)}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.internet)}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.leisure)}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-zinc-300">{formatNzd(r.contingencies)}</td>
                    <td className="px-1.5 py-2 whitespace-nowrap font-medium text-red-400">
                      {formatNzd(r.totalExpenses)}
                    </td>
                    <td
                      className={`px-1.5 py-2 whitespace-nowrap font-bold ${
                        r.savings < 0 ? "text-red-400" : "text-emerald-400"
                      }`}
                    >
                      {formatNzd(r.savings)}
                    </td>
                    <td className="px-1.5 py-2 whitespace-nowrap text-zinc-400">
                      {formatNzd(r.accumulated)}
                    </td>
                    <td className="px-1.5 py-2 text-right">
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