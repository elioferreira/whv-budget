"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { computeRows, MONTHS } from "@/lib/calc";
import { DEFAULT_FIXED } from "@/lib/defaults";
import type { FixedData, MonthEntry } from "@/types/budget";


const nzd = new Intl.NumberFormat("en-NZ", { style: "currency", currency: "NZD" });
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

type ProfileRow = {
  id: string;
  email: string;
  is_admin: boolean;
};

type MetaInfo = {
  full_name?: string;
  last_sign_in_at?: string | null;
};

export default function AdminPanel({
  currentUserId,
  userMeta,
}: {
  currentUserId: string;
  userMeta: Record<string, MetaInfo>;
}) {
  const supabase = createClient();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [fixedMap, setFixedMap] = useState<Record<string, FixedData>>({});
  const [entriesMap, setEntriesMap] = useState<Record<string, Record<string, MonthEntry>>>({});
  const [loading, setLoading] = useState(true);

  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, { text: string; isError: boolean }>>({});

  useEffect(() => {
    async function load() {
      const [{ data: profs }, { data: fixedRows }, { data: entryRows }] = await Promise.all([
        supabase.from("profiles").select("id, email, is_admin").order("email"),
        supabase.from("fixed_data").select("*"),
        supabase.from("monthly_entries").select("*"),
      ]);

      setProfiles(profs ?? []);

      const fMap: Record<string, FixedData> = {};
      (fixedRows ?? []).forEach((row) => {
        fMap[row.user_id] = {
          hourly_rate: Number(row.hourly_rate ?? DEFAULT_FIXED.hourly_rate),
          hours_per_week: Number(row.hours_per_week ?? DEFAULT_FIXED.hours_per_week),
          holiday_pay_rate: Number(row.holiday_pay_rate ?? DEFAULT_FIXED.holiday_pay_rate),
          tax_rate: Number(row.tax_rate ?? DEFAULT_FIXED.tax_rate),
          exchange_rate: Number(row.exchange_rate ?? DEFAULT_FIXED.exchange_rate),
          payday_weekday: Number(row.payday_weekday ?? DEFAULT_FIXED.payday_weekday),
        };
      });
      setFixedMap(fMap);

      const eMap: Record<string, Record<string, MonthEntry>> = {};
      (entryRows ?? []).forEach((row) => {
        if (!eMap[row.user_id]) eMap[row.user_id] = {};
        const hasAcc =
          row.acc_net !== null &&
          row.acc_net !== undefined &&
          !Number.isNaN(Number(row.acc_net));
        eMap[row.user_id][row.month] = {
          month: row.month,
          weeks: Number(row.weeks ?? 0),
          acc_gross: hasAcc ? Number(row.acc_gross ?? 0) : undefined,
          acc_holiday_pay: hasAcc ? Number(row.acc_holiday_pay ?? 0) : undefined,
          acc_tax: hasAcc ? Number(row.acc_tax ?? 0) : undefined,
          acc_net: hasAcc ? Number(row.acc_net ?? 0) : undefined,
          fuel: Number(row.fuel ?? 0),
          camping: Number(row.camping ?? 0),
          food: Number(row.food ?? 0),
          internet: Number(row.internet ?? 0),
          leisure: Number(row.leisure ?? 0),
          contingencies: Number(row.contingencies ?? 0),
        };
      });
      setEntriesMap(eMap);
      setLoading(false);
    }
    load();
  }, []);

  async function handleResetPassword(targetUserId: string) {
    const pwd = passwords[targetUserId] ?? "";
    if (pwd.trim().length < 6) {
      setFeedback((prev) => ({
        ...prev,
        [targetUserId]: { text: "A senha precisa ter pelo menos 6 caracteres.", isError: true },
      }));
      return;
    }

    setBusyUser(targetUserId);
    try {
      const res = await fetch("/api/admin/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId, newPassword: pwd }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback((prev) => ({
          ...prev,
          [targetUserId]: { text: data.error || "Erro ao trocar senha.", isError: true },
        }));
      } else {
        setFeedback((prev) => ({
          ...prev,
          [targetUserId]: { text: "Senha atualizada com sucesso!", isError: false },
        }));
        setPasswords((prev) => ({ ...prev, [targetUserId]: "" }));
      }
    } catch {
      setFeedback((prev) => ({
        ...prev,
        [targetUserId]: { text: "Falha de conexão.", isError: true },
      }));
    } finally {
      setBusyUser(null);
    }
  }

  const summaries = useMemo(() => {
    const out: Record<
      string,
      {
        totalWeeks: number;
        totalNet: number;
        totalExpenses: number;
        totalSavings: number;
        activeMonths: number;
      }
    > = {};

    profiles.forEach((p) => {
      const fixed = fixedMap[p.id] ?? DEFAULT_FIXED;
      const entries = entriesMap[p.id] ?? {};
      const rows = computeRows(fixed, MONTHS, entries);

      out[p.id] = {
        totalWeeks: rows.reduce((sum, r) => sum + r.weeks, 0),
        totalNet: rows.reduce((sum, r) => sum + r.net, 0),
        totalExpenses: rows.reduce((sum, r) => sum + r.totalExpenses, 0),
        totalSavings: rows.at(-1)?.accumulated ?? 0,
        activeMonths: rows.filter((r) => r.weeks > 0).length,
      };
    });

    return out;
  }, [profiles, fixedMap, entriesMap]);

  if (loading) {
    return <p className="p-6 text-sm text-zinc-400">Carregando usuários...</p>;
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {profiles.map((p) => {
          const meta = userMeta[p.id] ?? {};
          const name = meta.full_name || p.email.split("@")[0];
          const summary = summaries[p.id] ?? {
            totalWeeks: 0,
            totalNet: 0,
            totalExpenses: 0,
            totalSavings: 0,
            activeMonths: 0,
          };
          const fixed = fixedMap[p.id] ?? DEFAULT_FIXED;
          const fb = feedback[p.id];

          return (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 shadow-sm"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-zinc-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-zinc-100">{name}</h2>
                      {p.is_admin && (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Admin
                        </span>
                      )}
                      {p.id === currentUserId && (
                        <span className="rounded-full border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[10px] font-semibold text-teal-300">
                          Você
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-400">{p.email}</p>
                  </div>
                </div>

                {/* Resumo financeiro */}
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between rounded-lg bg-zinc-950/60 px-3 py-2">
                    <span className="text-zinc-400">Meses com registro</span>
                    <span className="font-semibold text-zinc-200">{summary.activeMonths} / 13</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-zinc-950/60 px-3 py-2">
                    <span className="text-zinc-400">Semanas registradas</span>
                    <span className="font-semibold text-zinc-200">{summary.totalWeeks}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-zinc-950/60 px-3 py-2">
                    <span className="text-zinc-400">Líquido acumulado</span>
                    <span className="font-semibold text-blue-300">{nzd.format(summary.totalNet)}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-zinc-950/60 px-3 py-2">
                    <span className="text-zinc-400">Gastos acumulados</span>
                    <span className="font-semibold text-red-300">{nzd.format(summary.totalExpenses)}</span>
                  </div>
                  <div className="flex justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2.5">
                    <div>
                      <p className="text-[11px] font-bold uppercase text-emerald-300">Economia total</p>
                      <p className="text-[10px] text-emerald-200/70">
                        {brl.format(summary.totalSavings * fixed.exchange_rate)}
                      </p>
                    </div>
                    <span className="self-center text-base font-bold text-emerald-200">
                      {nzd.format(summary.totalSavings)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Trocar senha */}
              <div className="mt-5 space-y-2 border-t border-zinc-800 pt-4">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                  Redefinir senha
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    placeholder="Nova senha (mín. 6)"
                    value={passwords[p.id] ?? ""}
                    onChange={(e) =>
                      setPasswords((prev) => ({ ...prev, [p.id]: e.target.value }))
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950/80 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-teal-500 focus:outline-none"
                  />
                  <button
                    onClick={() => handleResetPassword(p.id)}
                    disabled={busyUser === p.id}
                    className="shrink-0 rounded-lg border border-teal-500/40 bg-teal-950/60 px-3 py-1.5 text-xs font-semibold text-teal-200 transition hover:bg-teal-900/60 disabled:opacity-50"
                  >
                    {busyUser === p.id ? "..." : "Salvar"}
                  </button>
                </div>
                {fb && (
                  <p className={`text-[11px] ${fb.isError ? "text-red-400" : "text-emerald-400"}`}>
                    {fb.text}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}