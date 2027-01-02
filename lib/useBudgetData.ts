"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { computeWeeklyBase } from "@/lib/calc";
import { DEFAULT_FIXED } from "@/lib/defaults";
import { flushQueue, pendingSyncCount, syncWrite } from "@/lib/sync";
import type { FixedData, MonthEntry } from "@/types/budget";

export type Snapshot = {
  acc_gross: number;
  acc_holiday_pay: number;
  acc_tax: number;
  acc_net: number;
};

const payloadOf = (e: MonthEntry, userId: string) => ({
  month: e.month,
  weeks: e.weeks,
  acc_gross: e.acc_gross ?? null,
  acc_holiday_pay: e.acc_holiday_pay ?? null,
  acc_tax: e.acc_tax ?? null,
  acc_net: e.acc_net ?? null,
  fuel: e.fuel,
  camping: e.camping,
  food: e.food,
  internet: e.internet,
  leisure: e.leisure,
  contingencies: e.contingencies,
  user_id: userId,
});

// Payload sem as colunas `acc_*`, para bancos com schema antigo.
const legacyPayloadOf = (e: MonthEntry, userId: string) => ({
  month: e.month,
  weeks: e.weeks,
  fuel: e.fuel,
  camping: e.camping,
  food: e.food,
  internet: e.internet,
  leisure: e.leisure,
  contingencies: e.contingencies,
  user_id: userId,
});

export function useBudgetData(
  userId: string,
  showMsg: (text: string, isError?: boolean) => void,
) {
  const supabase = useMemo(() => createClient(), []);
  const showMsgRef = useRef(showMsg);
  showMsgRef.current = showMsg;

  const [fixed, setFixed] = useState<FixedData>(DEFAULT_FIXED);
  const [entries, setEntries] = useState<Record<string, MonthEntry>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [pendingSync, setPendingSync] = useState(0);
  const cacheKey = `whv:budget_cache:${userId}`;
  const cacheReadyRef = useRef(false);
  const reloadTimerRef = useRef<number | null>(null);

  const saveSnapshotLocal = useCallback(
    (month: string, entry: MonthEntry) => {
      try {
        const raw = localStorage.getItem(`whv:snaps:${userId}`);
        const snaps: Record<string, Snapshot> = raw ? JSON.parse(raw) : {};
        if (
          entry.acc_net !== undefined &&
          entry.acc_gross !== undefined &&
          entry.acc_holiday_pay !== undefined &&
          entry.acc_tax !== undefined
        ) {
          snaps[month] = {
            acc_gross: entry.acc_gross,
            acc_holiday_pay: entry.acc_holiday_pay,
            acc_tax: entry.acc_tax,
            acc_net: entry.acc_net,
          };
        } else {
          delete snaps[month];
        }
        localStorage.setItem(`whv:snaps:${userId}`, JSON.stringify(snaps));
      } catch {}
    },
    [userId],
  );

  const persistFixed = useCallback(
    async (next: FixedData) => {
      setFixed(next);
      const grossW = next.hourly_rate * next.hours_per_week;
      const res = await syncWrite(supabase, userId, {
        kind: "upsert",
        table: "fixed_data",
        payload: {
          user_id: userId,
          gross_weekly: grossW,
          tax_weekly: grossW * next.tax_rate,
          fixed_expenses_weekly: 0,
          ...next,
        },
        onConflict: "user_id",
      });
      if (!res.ok) showMsgRef.current(`Erro ao salvar: ${res.error}`, true);
      else if (res.queued) showMsgRef.current("Sem internet: salvo no aparelho, será sincronizado.");
      setPendingSync(pendingSyncCount(userId));
    },
    [supabase, userId],
  );

  const persistEntry = useCallback(
    async (entry: MonthEntry, msg: string) => {
      const res = await syncWrite(supabase, userId, {
        kind: "upsert",
        table: "monthly_entries",
        payload: payloadOf(entry, userId),
        fallbackPayload: legacyPayloadOf(entry, userId),
        onConflict: "user_id,month",
      });
      if (!res.ok) showMsgRef.current(`Erro ao salvar: ${res.error}`, true);
      else if (res.queued) showMsgRef.current(`${msg} (sem internet, será sincronizado)`);
      else showMsgRef.current(msg, false);
      setPendingSync(pendingSyncCount(userId));
    },
    [supabase, userId],
  );

  const load = useCallback(
    async (initial: boolean) => {
      if (initial) {
        setLoading(true);
        setLoadError(false);
      }
      try {
        if (typeof navigator === "undefined" || navigator.onLine !== false) {
          const flushed = await flushQueue(supabase, userId);
          if (flushed > 0) {
            showMsgRef.current(
              `${flushed} ${flushed === 1 ? "alteração pendente sincronizada" : "alterações pendentes sincronizadas"}`,
            );
          }
        }

        const [{ data: fixedRow, error: fixedError }, { data: entriesRows, error: entriesError }] =
          await Promise.all([
            supabase.from("fixed_data").select("*").eq("user_id", userId).maybeSingle(),
            supabase.from("monthly_entries").select("*").eq("user_id", userId),
          ]);

        if (fixedError || entriesError) {
          throw new Error(fixedError?.message || entriesError?.message || "Erro ao carregar dados");
        }

        let loadedFixed: FixedData = DEFAULT_FIXED;

        if (fixedRow) {
          loadedFixed = {
            hourly_rate: Number(fixedRow.hourly_rate ?? DEFAULT_FIXED.hourly_rate),
            hours_per_week: Number(fixedRow.hours_per_week ?? DEFAULT_FIXED.hours_per_week),
            holiday_pay_rate: Number(fixedRow.holiday_pay_rate ?? DEFAULT_FIXED.holiday_pay_rate),
            tax_rate: Number(fixedRow.tax_rate ?? DEFAULT_FIXED.tax_rate),
            exchange_rate: Number(fixedRow.exchange_rate ?? DEFAULT_FIXED.exchange_rate),
            payday_weekday: Number(fixedRow.payday_weekday ?? DEFAULT_FIXED.payday_weekday),
          };
          setFixed(loadedFixed);
        } else {
          const grossW = DEFAULT_FIXED.hourly_rate * DEFAULT_FIXED.hours_per_week;
          await syncWrite(supabase, userId, {
            kind: "upsert",
            table: "fixed_data",
            payload: {
              user_id: userId,
              gross_weekly: grossW,
              tax_weekly: grossW * DEFAULT_FIXED.tax_rate,
              fixed_expenses_weekly: 0,
              ...DEFAULT_FIXED,
            },
            onConflict: "user_id",
          });
        }

        let localSnaps: Record<string, Snapshot> = {};
        try {
          const rawSnaps = localStorage.getItem(`whv:snaps:${userId}`);
          if (rawSnaps) localSnaps = JSON.parse(rawSnaps);
        } catch {
          localSnaps = {};
        }

        const base = computeWeeklyBase(loadedFixed);
        const map: Record<string, MonthEntry> = {};
        const toPersist: Array<{ month: string; entry: MonthEntry }> = [];
        const nextSnaps: Record<string, Snapshot> = { ...localSnaps };

        (entriesRows ?? []).forEach((r) => {
          const weeks = Number(r.weeks ?? 0);
          const dbHasAcc =
            r.acc_net !== null && r.acc_net !== undefined && !Number.isNaN(Number(r.acc_net));
          const snap = localSnaps[r.month];

          let accGross: number | undefined;
          let accHoliday: number | undefined;
          let accTax: number | undefined;
          let accNet: number | undefined;

          const baseEntry = {
            month: r.month,
            weeks,
            fuel: Number(r.fuel ?? 0),
            camping: Number(r.camping ?? 0),
            food: Number(r.food ?? 0),
            internet: Number(r.internet ?? 0),
            leisure: Number(r.leisure ?? 0),
            contingencies: Number(r.contingencies ?? 0),
          };

          if (dbHasAcc) {
            accGross = Number(r.acc_gross ?? 0);
            accHoliday = Number(r.acc_holiday_pay ?? 0);
            accTax = Number(r.acc_tax ?? 0);
            accNet = Number(r.acc_net ?? 0);
            nextSnaps[r.month] = {
              acc_gross: accGross,
              acc_holiday_pay: accHoliday,
              acc_tax: accTax,
              acc_net: accNet,
            };
          } else if (snap) {
            accGross = snap.acc_gross;
            accHoliday = snap.acc_holiday_pay;
            accTax = snap.acc_tax;
            accNet = snap.acc_net;
            toPersist.push({
              month: r.month,
              entry: {
                ...baseEntry,
                acc_gross: accGross,
                acc_holiday_pay: accHoliday,
                acc_tax: accTax,
                acc_net: accNet,
              },
            });
          } else if (weeks > 0) {
            accGross = base.gross * weeks;
            accHoliday = base.holidayPay * weeks;
            accTax = base.tax * weeks;
            accNet = base.net * weeks;
            nextSnaps[r.month] = {
              acc_gross: accGross,
              acc_holiday_pay: accHoliday,
              acc_tax: accTax,
              acc_net: accNet,
            };
            toPersist.push({
              month: r.month,
              entry: {
                ...baseEntry,
                acc_gross: accGross,
                acc_holiday_pay: accHoliday,
                acc_tax: accTax,
                acc_net: accNet,
              },
            });
          }

          map[r.month] = {
            ...baseEntry,
            acc_gross: accGross,
            acc_holiday_pay: accHoliday,
            acc_tax: accTax,
            acc_net: accNet,
          };
        });

        try {
          localStorage.setItem(`whv:snaps:${userId}`, JSON.stringify(nextSnaps));
        } catch {}
        cacheReadyRef.current = true;
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ fixed: loadedFixed, entries: map }));
        } catch {}
        setEntries(map);
        setLoading(false);
        setLoadError(false);

        for (const item of toPersist) {
          const e = item.entry;
          await syncWrite(supabase, userId, {
            kind: "upsert",
            table: "monthly_entries",
            payload: payloadOf(e, userId),
            fallbackPayload: legacyPayloadOf(e, userId),
            onConflict: "user_id,month",
          });
        }
      } catch {
        // Sem internet: usa a última cópia salva no aparelho, se existir.
        let restored = false;
        if (initial) {
          try {
            const raw = localStorage.getItem(cacheKey);
            if (raw) {
              const cached = JSON.parse(raw) as { fixed?: FixedData; entries?: Record<string, MonthEntry> };
              if (cached?.fixed && cached?.entries) {
                setFixed({ ...DEFAULT_FIXED, ...cached.fixed });
                setEntries(cached.entries);
                cacheReadyRef.current = true;
                restored = true;
                showMsgRef.current("Sem internet: usando os dados salvos no aparelho.");
              }
            }
          } catch {}
        }
        if (initial) {
          setLoadError(!restored);
          setLoading(false);
        }
      }
      setPendingSync(pendingSyncCount(userId));
    },
    [supabase, userId, cacheKey],
  );

  useEffect(() => {
    load(true);
    const onOnline = () => load(false);
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [load]);

  // Guarda uma cópia local para abrir o app sem internet.
  useEffect(() => {
    if (!cacheReadyRef.current) return;
    try {
      localStorage.setItem(cacheKey, JSON.stringify({ fixed, entries }));
    } catch {}
  }, [fixed, entries, cacheKey]);

  // Sincronização em tempo real entre aparelhos (Supabase Realtime).
  useEffect(() => {
    const scheduleReload = () => {
      if (reloadTimerRef.current) window.clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = window.setTimeout(() => {
        void load(false);
      }, 500);
    };

    const channel = supabase
      .channel(`whv-budget-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fixed_data", filter: `user_id=eq.${userId}` },
        scheduleReload,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "monthly_entries", filter: `user_id=eq.${userId}` },
        scheduleReload,
      )
      .subscribe();

    return () => {
      if (reloadTimerRef.current) window.clearTimeout(reloadTimerRef.current);
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId, load]);

  const retry = useCallback(() => load(true), [load]);

  return {
    fixed,
    setFixed,
    entries,
    setEntries,
    loading,
    loadError,
    retry,
    persistFixed,
    persistEntry,
    saveSnapshotLocal,
    pendingSync,
  };
}
