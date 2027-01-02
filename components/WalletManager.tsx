"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Fuel,
  ShoppingCart,
  Tent,
  Wifi,
  Sparkles,
  Package,
  Pencil,
  Trash2,
  Check,
  BellRing,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { GroupMember, QuickExpenseItem, QuickCategoryKey } from "@/types/budget";
import { isDebtSettled } from "@/lib/debts";
import { parseNumber } from "@/lib/number";
import { todayIsoLocal } from "@/lib/date";
import { isMissingTableError, missingTableName, syncWrite } from "@/lib/sync";
import { memberDisplayName, memberRevTag } from "@/lib/members";
import { ensurePushSubscription } from "@/lib/push";
import { cdiFactor, type CdiPoint } from "@/lib/cdi";

type BrApplication = {
  id: string;
  date: string;
  institution: string;
  amountBrl: number;
  cdiPercent: number;
  createdAt: string;
};

const CAT_ICONS: Record<QuickCategoryKey, React.ComponentType<{ className?: string }>> = {
  fuel: Fuel,
  camping: Tent,
  food: ShoppingCart,
  internet: Wifi,
  leisure: Sparkles,
  contingencies: Package,
};

const CAT_LABELS: Record<QuickCategoryKey, string> = {
  fuel: "Combustível",
  camping: "Campings",
  food: "Alimentação",
  internet: "Internet",
  leisure: "Lazer",
  contingencies: "Imprevistos",
};

const numberBR = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const formatNzd = (v: number) => `NZ$ ${numberBR.format(Number(v) || 0)}`;
const formatBrl = (v: number) => `R$ ${numberBR.format(Number(v) || 0)}`;

function daysSince(dateStr: string): number {
  const d = new Date(dateStr + "T00:00:00");
  if (Number.isNaN(d.getTime())) return 0;
  const now = new Date();
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / 86400000));
}

function formatShortDatePt(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  if (Number.isNaN(d.getTime())) return "";
  const weekday = d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
  const day = String(d.getDate()).padStart(2, "0");
  const month = d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  return `${weekday}, ${day} ${month}`;
}

function formatFxUpdatedAt(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type FxAlert = { target: number; startRate?: number };

function isDownFxAlert(alert: FxAlert): boolean {
  return alert.startRate != null && alert.startRate > 0 && alert.target < alert.startRate;
}

type Props = {
  userId: string;
  members: GroupMember[];
  expenses: QuickExpenseItem[];
  exchangeRate: number;
  totalBudgetSavings: number;
  onToast: (text: string, isError?: boolean) => void;
  onRefreshExpenses: () => Promise<void>;
  onExchangeRateChange: (v: number) => void;
  initialTab?: "brasil" | "amigos";
};

export default function WalletManager({
  userId,
  members,
  expenses,
  exchangeRate,
  totalBudgetSavings,
  onToast,
  onRefreshExpenses,
  onExchangeRateChange,
  initialTab = "brasil",
}: Props) {
  const supabase = createClient();

  const [tab, setTab] = useState<"brasil" | "amigos">(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Estado Brasil
  const [applications, setApplications] = useState<BrApplication[]>([]);
  const [simNzdText, setSimNzdText] = useState("");
  const [simRateText, setSimRateText] = useState(() => String(exchangeRate || 3.03));
  const [applyDate, setApplyDate] = useState("");
  const [applyInstitution, setApplyInstitution] = useState("");
  const [applyValueText, setApplyValueText] = useState("");
  const [applyCdiPctText, setApplyCdiPctText] = useState("102");

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [rates, setRates] = useState({ selic: 13.75, cdi: 13.65 });

  // Estado da cotação NZD -> BRL e do alerta
  const [fxRate, setFxRate] = useState<number | null>(null);
  const [fxUpdatedAt, setFxUpdatedAt] = useState<number | null>(null);
  const [fxAlert, setFxAlert] = useState<FxAlert | null>(null);
  const [fxAlertTargetText, setFxAlertTargetText] = useState("");
  const [fxAlertHit, setFxAlertHit] = useState(false);
  const [fxAlertEditing, setFxAlertEditing] = useState(false);
  const [missingTables, setMissingTables] = useState<string[]>([]);
  const [realtimeTick, setRealtimeTick] = useState(0);
  const [cdiPoints, setCdiPoints] = useState<CdiPoint[]>([]);
  const fxNotifiedRef = useRef<string>("");
  const warnedTablesRef = useRef<Set<string>>(new Set());

  const storageKey = `whv:br_applications:${userId}`;
  const alertKey = `whv:fx_alert:${userId}`;
  const currentFx = fxRate && fxRate > 0 ? fxRate : exchangeRate > 0 ? exchangeRate : 3.03;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setApplications(parsed);
      }
    } catch {}
  }, [storageKey]);

  useEffect(() => {
    let alive = true;
    fetch("/api/rates")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data) return;
        if (Number(data.selic) > 0 && Number(data.cdi) > 0) {
          setRates({ selic: Number(data.selic), cdi: Number(data.cdi) });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  function reportMissingTable(table: string, error: unknown) {
    if (!isMissingTableError(error as { code?: string; message?: string } | string | null)) return;
    const name = missingTableName(error as { message?: string } | string | null) || table;
    setMissingTables((prev) => (prev.includes(name) ? prev : [...prev, name]));
    if (!warnedTablesRef.current.has(name)) {
      warnedTablesRef.current.add(name);
      onToast(`Tabela ${name} ausente no Supabase. Rode o SQL do projeto.`, true);
    }
  }

  // Sincronização em tempo real da carteira entre aparelhos.
  useEffect(() => {
    const bump = () => setRealtimeTick((t) => t + 1);
    const channel = supabase
      .channel(`whv-wallet-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "br_applications", filter: `user_id=eq.${userId}` },
        bump,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fx_alerts", filter: `user_id=eq.${userId}` },
        bump,
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Carrega aplicações da nuvem (se a tabela existir). Se falhar, usa só o aparelho.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("br_applications")
          .select("*")
          .order("created_at", { ascending: false });
        if (!alive) return;
        if (error) {
          reportMissingTable("br_applications", error);
          return;
        }
        if (!Array.isArray(data) || data.length === 0) return;
        const cloud: BrApplication[] = data.map((row) => ({
          id: String(row.id),
          date: String(row.date ?? ""),
          institution: String(row.institution ?? ""),
          amountBrl: Number(row.amount_brl ?? 0),
          cdiPercent: Number(row.cdi_percent ?? 102),
          createdAt: String(row.created_at ?? new Date().toISOString()),
        }));
        setApplications(cloud);
        try {
          localStorage.setItem(storageKey, JSON.stringify(cloud));
        } catch {}
      } catch {}
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, realtimeTick]);

  useEffect(() => {
    setSimRateText(String(exchangeRate || 3.03));
  }, [exchangeRate]);

  // Carrega o alerta salvo no aparelho.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(alertKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<FxAlert>;
      const target = Number(parsed?.target);
      if (target > 0) {
        const next: FxAlert = {
          target,
          startRate: Number(parsed.startRate) > 0 ? Number(parsed.startRate) : undefined,
        };
        setFxAlert(next);
        setFxAlertTargetText(String(target).replace(".", ","));
      }
    } catch {}
  }, [alertKey]);

  // Sincroniza o alerta com a nuvem (entre aparelhos).
  useEffect(() => {
    let alive = true;
    const loadCloudAlert = async () => {
      try {
        const { data, error } = await supabase
          .from("fx_alerts")
          .select("*")
          .eq("user_id", userId)
          .maybeSingle();
        if (!alive) return;
        if (error) {
          reportMissingTable("fx_alerts", error);
          return;
        }
        if (!data) return;
        const active = data.active !== false;
        const target = Number(data.target);
        if (active && target > 0) {
          const next: FxAlert = {
            target,
            startRate: Number(data.start_rate) > 0 ? Number(data.start_rate) : undefined,
          };
          setFxAlert(next);
          setFxAlertTargetText(String(target).replace(".", ","));
          try {
            localStorage.setItem(alertKey, JSON.stringify(next));
          } catch {}
        } else if (!active) {
          setFxAlert(null);
          setFxAlertTargetText("");
          try {
            localStorage.removeItem(alertKey);
          } catch {}
        }
      } catch {}
    };
    void loadCloudAlert();
    const onOnline = () => void loadCloudAlert();
    const onVisible = () => {
      if (document.visibilityState === "visible") void loadCloudAlert();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, realtimeTick]);

  // Busca a cotação NZD -> BRL e atualiza a cada 10 minutos.
  useEffect(() => {
    let alive = true;
    const loadFx = () => {
      fetch("/api/fx")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!alive || !data) return;
          const rate = Number(data.rate);
          if (rate > 0) {
            setFxRate(rate);
            setFxUpdatedAt(Number(data.updatedAt) || Date.now());
          }
        })
        .catch(() => {});
    };
    loadFx();
    const timer = window.setInterval(loadFx, 10 * 60 * 1000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  // Verifica se o alerta foi atingido.
  useEffect(() => {
    if (!fxAlert) {
      setFxAlertHit(false);
      return;
    }
    const hit = isDownFxAlert(fxAlert)
      ? currentFx <= fxAlert.target
      : currentFx >= fxAlert.target;
    setFxAlertHit(hit);
    const sig = `${fxAlert.target}`;
    if (hit && fxNotifiedRef.current !== sig) {
      fxNotifiedRef.current = sig;
      onToast(`Cotação em ${formatBrl(currentFx)}: alerta atingido!`);
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("WHV Finance", {
            body: `1 NZ$ = ${formatBrl(currentFx)}. Seu alerta de ${formatBrl(fxAlert.target)} foi atingido.`,
          });
        }
      } catch {}
    }
    if (!hit) fxNotifiedRef.current = "";
  }, [fxAlert, currentFx, onToast]);

  async function handleSaveFxAlert() {
    const target = parseNumber(fxAlertTargetText);
    if (!(target > 0)) {
      onToast("Informe um valor para o alerta.", true);
      return;
    }
    const sameAlert = fxAlert && fxAlert.target === target;
    const next: FxAlert = {
      target,
      startRate: sameAlert ? fxAlert.startRate : currentFx,
    };
    setFxAlert(next);
    setFxAlertEditing(false);
    try {
      localStorage.setItem(alertKey, JSON.stringify(next));
    } catch {}
    fxNotifiedRef.current = "";
    const res = await syncWrite(supabase, userId, {
      kind: "upsert",
      table: "fx_alerts",
      payload: {
        user_id: userId,
        target: next.target,
        start_rate: next.startRate ?? null,
        active: true,
        updated_at: new Date().toISOString(),
      },
      onConflict: "user_id",
    });
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {}
    }
    void ensurePushSubscription(supabase, userId);
    if (res.queued) onToast("Alerta registrado! Sem internet: salvo no aparelho.");
    else if (!res.ok) {
      reportMissingTable("fx_alerts", res.error);
      onToast("Alerta salvo no aparelho, mas não sincronizou.", true);
    } else onToast("Alerta registrado!");
  }

  useEffect(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      void ensurePushSubscription(supabase, userId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  async function handleRemoveFxAlert() {
    setFxAlert(null);
    setFxAlertTargetText("");
    setFxAlertEditing(false);
    fxNotifiedRef.current = "";
    try {
      localStorage.removeItem(alertKey);
    } catch {}
    const res = await syncWrite(supabase, userId, {
      kind: "upsert",
      table: "fx_alerts",
      payload: {
        user_id: userId,
        target: 0,
        start_rate: null,
        active: false,
        updated_at: new Date().toISOString(),
      },
      onConflict: "user_id",
    });
    if (res.queued) onToast("Sem internet: remoção salva no aparelho.");
    else onToast("Alerta removido.");
  }

  const fxAlertProgress = (() => {
    if (!fxAlert || fxAlertHit) return 0;
    const start = fxAlert.startRate ?? 0;
    if (!(start > 0)) return 0;
    const down = isDownFxAlert(fxAlert);
    const total = down ? start - fxAlert.target : fxAlert.target - start;
    if (total <= 0) return 0;
    const done = down ? start - currentFx : currentFx - start;
    return Math.min(100, Math.max(0, (done / total) * 100));
  })();

  const cdiPct = rates.cdi;

  const appliedTotalBrl = useMemo(
    () => applications.reduce((sum, a) => sum + Number(a.amountBrl || 0), 0),
    [applications]
  );

  // CDI diário real do BCB para o período das aplicações.
  useEffect(() => {
    const dates = applications.map((a) => a.date).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    if (dates.length === 0) {
      setCdiPoints([]);
      return;
    }
    const from = dates.sort()[0];
    let alive = true;
    fetch(`/api/cdi?from=${from}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data) return;
        const points = Array.isArray(data.points) ? (data.points as CdiPoint[]) : [];
        setCdiPoints(points);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [applications]);

  const appValueNow = useMemo(() => {
    return (app: BrApplication) => {
      if (cdiPoints.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(app.date)) {
        const factor = cdiFactor(cdiPoints, app.date, todayIsoLocal(), app.cdiPercent);
        if (factor > 1) return app.amountBrl * factor;
      }
      const days = daysSince(app.date);
      const annualRate = (cdiPct / 100) * (app.cdiPercent / 100);
      const dailyRate = Math.pow(1 + annualRate, 1 / 365) - 1;
      return app.amountBrl * Math.pow(1 + dailyRate, days);
    };
  }, [cdiPct, cdiPoints]);

  const currentBrlTotal = useMemo(() => {
    return applications.reduce((sum, app) => sum + appValueNow(app), 0);
  }, [applications, appValueNow]);

  const yieldBrlTotal = Math.max(0, currentBrlTotal - appliedTotalBrl);

  const rateSafe = exchangeRate > 0 ? exchangeRate : 3.03;
  const appliedInNzd = appliedTotalBrl / rateSafe;
  const availableNzd = Math.max(0, totalBudgetSavings - appliedInNzd);

  const simNzd = parseNumber(simNzdText);
  const simRate = parseNumber(simRateText) || rateSafe;
  const simReceiveBrl = simNzd * simRate;

  const effectiveCdiPct = useMemo(() => {
    const pct = parseNumber(applyCdiPctText) || 102;
    return cdiPct * (pct / 100);
  }, [applyCdiPctText]);

  function handleSimRateChange(val: string) {
    const cleaned = val.replace(/[^0-9.,]/g, "");
    setSimRateText(cleaned);
    const num = parseNumber(cleaned);
    if (num > 0) onExchangeRateChange(num);
  }

  function saveApplications(next: BrApplication[]) {
    setApplications(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  }

  async function syncApplication(kind: "save" | "delete", app: BrApplication) {
    const res = await syncWrite(supabase, userId, {
      kind: kind === "delete" ? "delete" : "upsert",
      table: "br_applications",
      payload:
        kind === "delete"
          ? undefined
          : {
              id: app.id,
              user_id: userId,
              date: app.date,
              institution: app.institution,
              amount_brl: app.amountBrl,
              cdi_percent: app.cdiPercent,
              created_at: app.createdAt,
            },
      onConflict: kind === "delete" ? undefined : "id",
      match: kind === "delete" ? { id: app.id } : undefined,
    });
    if (res.queued) onToast("Sem internet: salvo no aparelho.");
  }

  function resetForm() {
    setEditingId(null);
    setApplyDate("");
    setApplyInstitution("");
    setApplyValueText("");
    setApplyCdiPctText("102");
  }

  function handleEditApplication(app: BrApplication) {
    setEditingId(app.id);
    setApplyDate(app.date ? app.date.split("-").reverse().join("/") : "");
    setApplyInstitution(app.institution);
    setApplyValueText(String(app.amountBrl).replace(".", ","));
    setApplyCdiPctText(String(app.cdiPercent || 102));
  }

  function handleDeleteApplication(app: BrApplication) {
    if (!window.confirm("Apagar esta aplicação?")) return;
    saveApplications(applications.filter((a) => a.id !== app.id));
    if (editingId === app.id) resetForm();
    void syncApplication("delete", app);
    onToast("Aplicação apagada.");
  }

  function handleRegisterApplication() {
    const val = parseNumber(applyValueText);
    const pct = parseNumber(applyCdiPctText) || 102;
    if (!applyInstitution.trim() || val <= 0) {
      onToast("Preencha instituição e valor aplicado.", true);
      return;
    }

    let isoDate = todayIsoLocal();
    if (applyDate) {
      const parts = applyDate.split("/");
      if (parts.length === 3) {
        const [dd, mm, yyyy] = parts;
        if (dd && mm && yyyy) {
          isoDate = `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
        }
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(applyDate)) {
        isoDate = applyDate;
      }
    }

    if (editingId) {
      const updated: BrApplication = {
        id: editingId,
        date: isoDate,
        institution: applyInstitution.trim(),
        amountBrl: val,
        cdiPercent: pct,
        createdAt:
          applications.find((a) => a.id === editingId)?.createdAt ?? new Date().toISOString(),
      };
      saveApplications(applications.map((a) => (a.id === editingId ? updated : a)));
      resetForm();
      void syncApplication("save", updated);
      onToast("Aplicação atualizada!");
      return;
    }

    const newApp: BrApplication = {
      id: crypto.randomUUID(),
      date: isoDate,
      institution: applyInstitution.trim(),
      amountBrl: val,
      cdiPercent: pct,
      createdAt: new Date().toISOString(),
    };

    saveApplications([newApp, ...applications]);
    resetForm();
    void syncApplication("save", newApp);
    onToast("Aplicação registrada!");
  }

  // Acertos Amigos
  const memberMap = useMemo(() => {
    const m: Record<string, GroupMember> = {};
    members.forEach((x) => (m[x.id] = x));
    return m;
  }, [members]);

  const detailedDebts = useMemo(() => {
    const map: Record<
      string,
      {
        theyOweMe: number;
        iOweThem: number;
        items: Array<{
          direction: "receive" | "pay";
          expenseId: string;
          description: string;
          category: QuickCategoryKey;
          amount: number;
          date: string;
        }>;
      }
    > = {};

    expenses.forEach((ex) => {
      if (ex.settled) return;
      if (!ex.split_with || ex.split_with.length === 0) return;
      const participants = Array.from(new Set([ex.paid_by, ...ex.split_with]));
      if (participants.length < 2) return;

      const share = Number(ex.amount) / participants.length;

      if (ex.paid_by === userId) {
        participants.forEach((pid) => {
          if (pid === userId) return;
          if (isDebtSettled(ex, pid)) return;
          if (!map[pid]) map[pid] = { theyOweMe: 0, iOweThem: 0, items: [] };
          map[pid].theyOweMe += share;
          map[pid].items.push({
            direction: "receive",
            expenseId: ex.id,
            description: ex.description || CAT_LABELS[ex.category] || "Gasto",
            category: ex.category,
            amount: share,
            date: ex.expense_date || ex.created_at?.slice(0, 10) || "",
          });
        });
      } else if (participants.includes(userId)) {
        if (isDebtSettled(ex, userId)) return;
        const payer = ex.paid_by;
        if (!map[payer]) map[payer] = { theyOweMe: 0, iOweThem: 0, items: [] };
        map[payer].iOweThem += share;
        map[payer].items.push({
          direction: "pay",
          expenseId: ex.id,
          description: ex.description || CAT_LABELS[ex.category] || "Gasto",
          category: ex.category,
          amount: share,
          date: ex.expense_date || ex.created_at?.slice(0, 10) || "",
        });
      }
    });

    return map;
  }, [expenses, userId]);

  const friendsList = useMemo(() => {
    return Object.entries(detailedDebts)
      .map(([friendId, data]) => {
        const m = memberMap[friendId];
        const name = m ? memberDisplayName(m) : "Amigo";
        const revtag = m ? memberRevTag(m) : "@amigo";
        const net = data.theyOweMe - data.iOweThem;
        return {
          friendId,
          name,
          revtag,
          theyOweMe: data.theyOweMe,
          iOweThem: data.iOweThem,
          net,
          items: data.items,
        };
      })
      .filter((x) => Math.abs(x.net) > 0.01 || x.items.length > 0)
      .sort((a, b) => b.net - a.net);
  }, [detailedDebts, memberMap]);

  const totalToPay = useMemo(
    () => friendsList.reduce((sum, f) => sum + Math.max(0, f.iOweThem - f.theyOweMe), 0),
    [friendsList]
  );
  const totalToReceive = useMemo(
    () => friendsList.reduce((sum, f) => sum + Math.max(0, f.theyOweMe - f.iOweThem), 0),
    [friendsList]
  );
  const peopleToPayCount = friendsList.filter((f) => f.iOweThem - f.theyOweMe > 0.01).length;
  const peopleToReceiveCount = friendsList.filter((f) => f.theyOweMe - f.iOweThem > 0.01).length;

  async function copyText(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onToast("Não foi possível copiar.", true);
    }
  }

  async function settleFriendExpenses(friendId: string) {
    try {
      let failed = false;
      let errorMessage = "";
      for (const ex of expenses) {
        if (ex.settled) continue;
        if (!ex.split_with?.includes(friendId) && ex.paid_by !== friendId) continue;

        // Quita só a parte de quem deve: o amigo (se você pagou) ou você (se ele pagou).
        let debtorId: string | null = null;
        if (ex.paid_by === userId && ex.split_with.includes(friendId)) {
          debtorId = friendId;
        } else if (ex.paid_by === friendId && ex.split_with.includes(userId)) {
          debtorId = userId;
        }
        if (!debtorId) continue;
        if (isDebtSettled(ex, debtorId)) continue;

        const settledWith = Array.from(new Set([...(ex.settled_with ?? []), debtorId]));
        const res = await syncWrite(supabase, userId, {
          kind: "update",
          table: "quick_expenses",
          payload: { settled_with: settledWith },
          match: { id: ex.id },
        });
        if (!res.ok) {
          failed = true;
          if (!errorMessage) errorMessage = res.error ?? "Erro ao salvar.";
        }
      }
      await onRefreshExpenses();
      if (failed) {
        onToast(`Não foi possível salvar o acerto: ${errorMessage}`, true);
      } else {
        onToast("Acerto marcado como concluído!");
      }
    } catch {
      onToast("Erro ao marcar como acertado.", true);
    }
  }

  return (
    <div className="space-y-4 pb-28">
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-1">
        <button
          type="button"
          onClick={() => setTab("brasil")}
          className={`rounded-xl py-2.5 text-xs font-bold transition ${
            tab === "brasil"
              ? "bg-zinc-800 text-white shadow-sm"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Brasil
        </button>
        <button
          type="button"
          onClick={() => setTab("amigos")}
          className={`rounded-xl py-2.5 text-xs font-bold transition ${
            tab === "amigos"
              ? "bg-zinc-800 text-white shadow-sm"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Amigos
        </button>
      </div>

      {tab === "brasil" && (
        <div className="space-y-4">
          {missingTables.length > 0 && (
            <div className="rounded-2xl border border-red-500/40 bg-red-950/30 p-3.5 text-[11px] leading-snug text-red-200">
              Falta criar no Supabase: <strong>{missingTables.join(", ")}</strong>. Rode os
              arquivos SQL do projeto no SQL Editor do Supabase.
            </div>
          )}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <div className="whv-fx-card rounded-2xl border border-zinc-700/70 p-4">
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox="0 0 400 140"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="whvFxArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="whvFxLine" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0" />
                    <stop offset="55%" stopColor="#2dd4bf" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.85" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 112 C 35 100, 55 118, 85 94 S 130 78, 160 88 S 205 58, 235 68 S 285 36, 315 50 S 365 22, 400 30 L 400 140 L 0 140 Z"
                  fill="url(#whvFxArea)"
                />
                <path
                  id="whvFxLinePath"
                  d="M0 112 C 35 100, 55 118, 85 94 S 130 78, 160 88 S 205 58, 235 68 S 285 36, 315 50 S 365 22, 400 30"
                  fill="none"
                  stroke="url(#whvFxLine)"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
                <circle r="9" fill="#2dd4bf" opacity="0.25">
                  <animateMotion dur="7s" repeatCount="indefinite">
                    <mpath href="#whvFxLinePath" />
                  </animateMotion>
                </circle>
                <circle r="3" fill="#5eead4">
                  <animateMotion dur="7s" repeatCount="indefinite">
                    <mpath href="#whvFxLinePath" />
                  </animateMotion>
                </circle>
              </svg>

              <div className="relative">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                    <BellRing className="h-3.5 w-3.5 text-teal-400" />
                    Cotação NZD → BRL
                  </p>
                  <span className="flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {fxRate ? "Ao vivo" : "Orçamento"}
                  </span>
                </div>

                <div className="mt-4">
                  <p className="text-[11px] font-medium text-zinc-400">
                    1 dólar neozelandês
                  </p>
                  <p className="mt-1 text-3xl font-black leading-none tracking-tight tabular-nums text-white">
                    {formatBrl(currentFx)}
                  </p>
                </div>

                <p className="mt-4 border-t border-white/10 pt-2.5 text-[10px] text-zinc-400">
                  {fxRate && fxUpdatedAt
                    ? `Atualizado em ${formatFxUpdatedAt(fxUpdatedAt)}`
                    : "Sem cotação ao vivo agora. Usando a cotação do orçamento."}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-white">Alerta de cotação</p>
                  <p className="text-[11px] text-zinc-400">
                    Avisa quando o valor chegar onde você quer
                  </p>
                </div>
                {!fxAlert && (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-zinc-950 text-zinc-400">
                    <BellRing className="h-4 w-4" />
                  </span>
                )}
              </div>

              {fxAlert && !fxAlertEditing ? (
                <div
                  className={`mt-3 rounded-2xl border p-3.5 ${
                    fxAlertHit
                      ? "border-teal-500/40 bg-teal-950/40"
                      : "border-zinc-800 bg-zinc-950/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          fxAlertHit
                            ? "bg-teal-500/20 text-teal-300"
                            : "bg-zinc-800 text-zinc-200"
                        }`}
                      >
                        <BellRing className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-[11px] font-semibold ${
                            fxAlertHit ? "text-teal-300" : "text-zinc-400"
                          }`}
                        >
                          {fxAlertHit ? "Alerta atingido!" : "Avisar quando chegar em"}
                        </p>
                        <p className="text-lg font-black leading-tight tabular-nums text-white">
                          {formatBrl(fxAlert.target)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (fxAlert) {
                            setFxAlertTargetText(String(fxAlert.target).replace(".", ","));
                          }
                          setFxAlertEditing(true);
                        }}
                        aria-label="Alterar alerta"
                        className="rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveFxAlert}
                        aria-label="Remover alerta"
                        className="rounded-lg p-2 text-red-400 transition hover:bg-zinc-800 hover:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {fxAlertHit ? (
                    <p className="mt-3 text-[11px] leading-snug text-zinc-300">
                      A cotação de hoje ({formatBrl(currentFx)}) já está no valor que você pediu.
                    </p>
                  ) : (
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[10px] font-medium text-zinc-400">
                        <span>Hoje: {formatBrl(currentFx)}</span>
                        <span>Faltam {formatBrl(Math.abs(fxAlert.target - currentFx))}</span>
                      </div>
                      {fxAlertProgress > 0 && (
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-teal-400"
                            style={{ width: `${fxAlertProgress}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-3">
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    Valor alvo para 1 NZ$ (em R$)
                  </label>
                  <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950 px-3.5 py-3 focus-within:border-teal-500">
                    <span className="text-sm font-bold text-zinc-400">R$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0,00"
                      value={fxAlertTargetText}
                      onChange={(e) =>
                        setFxAlertTargetText(e.target.value.replace(/[^0-9.,-]/g, ""))
                      }
                      className="w-full bg-transparent text-right text-lg font-black tabular-nums text-white placeholder:text-zinc-600 focus:outline-none"
                    />
                  </div>

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={handleSaveFxAlert}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-500/40 bg-teal-500/15 py-3 text-xs font-bold text-teal-200 transition hover:bg-teal-500/25"
                    >
                      <BellRing className="h-4 w-4" />
                      {fxAlert ? "Salvar alteração" : "Registrar alerta"}
                    </button>
                    {fxAlert && (
                      <button
                        type="button"
                        onClick={() => setFxAlertEditing(false)}
                        className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-xs font-bold text-zinc-200 transition hover:bg-zinc-900"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>

                  <p className="mt-2 text-[10px] leading-snug text-zinc-500">
                    O aviso aparece com o app aberto. Autorize as notificações para receber um
                    alerta no celular.
                  </p>
                </div>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <div className="relative grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-sky-400">
                  Recebido em NZD
                </p>
                <p className="mt-1.5 text-base font-black tabular-nums text-white min-[380px]:text-xl">
                  {formatNzd(availableNzd)}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                  Sua economia do orçamento, ainda em dólar neozelandês
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-400">
                  Aplicado no Brasil
                </p>
                <p className="mt-1.5 text-base font-black tabular-nums text-white min-[380px]:text-xl">
                  {formatBrl(appliedTotalBrl)}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                  O que você enviou e está rendendo no banco
                </p>
              </div>

              <div className="pointer-events-none absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 text-xs text-zinc-300">
                →
              </div>
            </div>

            <p className="mt-3 text-xs text-zinc-400">
              Disponível para converter e aplicar:{" "}
              <span className="font-bold text-sky-400">{formatNzd(availableNzd)}</span>
            </p>
          </section>

          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <h2 className="text-sm font-bold text-white">Conversão NZD → BRL</h2>
            <p className="text-[11px] text-zinc-400">
              Simule quanto vira em reais antes de enviar
            </p>

            <div className="mt-3 grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Valor em NZ$</label>
                <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 focus-within:border-teal-500">
                  <span className="text-xs font-semibold text-zinc-400">NZ$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={simNzdText}
                    onChange={(e) => setSimNzdText(e.target.value.replace(/[^0-9.,-]/g, ""))}
                    className="w-full bg-transparent text-right text-sm font-bold tabular-nums text-white placeholder:text-zinc-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Cotação</label>
                <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 focus-within:border-teal-500">
                  <span className="text-xs font-semibold text-zinc-400">R$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={simRateText}
                    onChange={(e) => handleSimRateChange(e.target.value)}
                    className="w-full bg-transparent text-right text-sm font-bold tabular-nums text-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setSimNzdText(availableNzd.toFixed(2).replace(".", ","))}
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 transition hover:bg-zinc-900"
              >
                Usar tudo
              </button>
              <button
                type="button"
                onClick={() => setSimNzdText((availableNzd / 2).toFixed(2).replace(".", ","))}
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 transition hover:bg-zinc-900"
              >
                50%
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-3">
              <span className="text-xs text-zinc-400">Você recebe</span>
              <span className="text-base font-black tabular-nums text-emerald-400">
                {formatBrl(simReceiveBrl)}
              </span>
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <h2 className="text-sm font-bold text-white">Aplicar no Brasil</h2>
            <p className="text-[11px] text-zinc-400">
              Registre cada valor que você colocou para render
            </p>

            <div className="mt-3 grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Data</label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="dd/mm/aaaa"
                  value={applyDate}
                  onChange={(e) => setApplyDate(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Instituição</label>
                <input
                  type="text"
                  autoComplete="off"
                  placeholder="Ex.: Nubank"
                  value={applyInstitution}
                  onChange={(e) => setApplyInstitution(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Valor aplicado</label>
                <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 focus-within:border-teal-500">
                  <span className="text-xs font-semibold text-zinc-400">R$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={applyValueText}
                    onChange={(e) => setApplyValueText(e.target.value.replace(/[^0-9.,-]/g, ""))}
                    className="w-full bg-transparent text-right text-sm font-bold tabular-nums text-white placeholder:text-zinc-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">% do CDI</label>
                <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 focus-within:border-teal-500">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={applyCdiPctText}
                    onChange={(e) => setApplyCdiPctText(e.target.value.replace(/[^0-9]/g, ""))}
                    className="w-full bg-transparent text-sm font-bold text-white focus:outline-none"
                  />
                  <span className="text-xs font-semibold text-zinc-400">%</span>
                </div>
              </div>
            </div>

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={handleRegisterApplication}
                className="w-full rounded-xl border border-teal-500/40 bg-teal-500/15 py-3 text-xs font-bold text-teal-200 transition hover:bg-teal-500/25"
              >
                {editingId ? "Salvar alteração" : "Registrar aplicação"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-xs font-bold text-zinc-200 transition hover:bg-zinc-900"
                >
                  Cancelar
                </button>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <h2 className="text-sm font-bold text-white">Rendimento no Brasil</h2>
            <p className="text-[11px] text-zinc-400">
              Calculado com a Selic e o CDI de hoje (Banco Central)
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] text-zinc-400">Valor atual</p>
                <p className="mt-1 text-xl font-black tabular-nums text-white">
                  {formatBrl(currentBrlTotal)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">Rendimento</p>
                <p className="mt-1 text-xl font-black tabular-nums text-emerald-400">
                  +{formatBrl(yieldBrlTotal)}
                </p>
              </div>
            </div>

            <div className="my-4 border-t border-zinc-800" />

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <p className="text-[11px] text-zinc-400">Selic</p>
                <p className="mt-0.5 font-bold text-white">
                  {rates.selic.toFixed(2).replace(".", ",")}%
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">CDI</p>
                <p className="mt-0.5 font-bold text-white">
                  {rates.cdi.toFixed(2).replace(".", ",")}%
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-400">
                  Rende a {applyCdiPctText || 102}%
                </p>
                <p className="mt-0.5 font-bold text-teal-300">
                  {effectiveCdiPct.toFixed(2).replace(".", ",")}% a.a.
                </p>
              </div>
            </div>
          </section>

          {applications.length > 0 && (
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
              <h2 className="text-sm font-bold text-white">Minhas aplicações</h2>
              <p className="text-[11px] text-zinc-400">
                Cada valor aplicado e quanto já rende
              </p>

              <div className="mt-3 space-y-3">
                {applications.map((app) => {
                  const now = appValueNow(app);
                  const gain = Math.max(0, now - app.amountBrl);
                  const isEditing = editingId === app.id;
                  return (
                    <div
                      key={app.id}
                      className={`rounded-xl border p-3.5 ${
                        isEditing
                          ? "border-teal-500/40 bg-zinc-950/70"
                          : "border-zinc-800 bg-zinc-950/70"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-white">
                            {app.institution}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {formatShortDatePt(app.date)} · {app.cdiPercent}% do CDI
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditApplication(app)}
                            aria-label="Editar aplicação"
                            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteApplication(app)}
                            aria-label="Apagar aplicação"
                            className="rounded-lg p-1.5 text-red-400 transition hover:bg-zinc-800 hover:text-red-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <p className="text-[10px] text-zinc-400">Aplicado</p>
                          <p className="font-bold tabular-nums text-white">
                            {formatBrl(app.amountBrl)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-zinc-400">Hoje</p>
                          <p className="font-bold tabular-nums text-white">
                            {formatBrl(now)}
                          </p>
                          <p className="text-[10px] font-semibold tabular-nums text-emerald-400">
                            +{formatBrl(gain)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === "amigos" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 shadow-sm">
            <h2 className="text-sm font-bold text-white">Acerto com os amigos</h2>
            <p className="text-[11px] text-zinc-400">
              Os gastos divididos na aba Anotar entram aqui.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-red-400">
                  A pagar
                </p>
                <p className="mt-1 text-lg font-black tabular-nums text-white">
                  {formatNzd(totalToPay)}
                </p>
                <p className="text-[11px] text-zinc-400">
                  Para {peopleToPayCount} {peopleToPayCount === 1 ? "pessoa" : "pessoas"}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-400">
                  A receber
                </p>
                <p className="mt-1 text-lg font-black tabular-nums text-white">
                  {formatNzd(totalToReceive)}
                </p>
                <p className="text-[11px] text-zinc-400">
                  De {peopleToReceiveCount} {peopleToReceiveCount === 1 ? "pessoa" : "pessoas"}
                </p>
              </div>
            </div>
          </section>

          {friendsList.length > 0 && (
            <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              O QUE CADA UM DEVE
            </p>
          )}

          <div className="space-y-4">
            {friendsList.map((friend) => {
              const iOwe = friend.iOweThem - friend.theyOweMe > 0.01;
              const theyOwe = friend.theyOweMe - friend.iOweThem > 0.01;
              const netAmount = Math.abs(friend.theyOweMe - friend.iOweThem);
              if (!iOwe && !theyOwe) return null;

              return (
                <div
                  key={friend.friendId}
                  className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/70 shadow-sm"
                >
                  <div className="flex items-center justify-between border-b border-zinc-800 p-4">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold ${
                          iOwe
                            ? "bg-red-500/20 text-red-300"
                            : "bg-emerald-500/20 text-emerald-300"
                        }`}
                      >
                        {friend.name.charAt(0).toUpperCase()}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-white">{friend.name}</p>
                        <p
                          className={`text-xs font-medium ${
                            iOwe ? "text-red-400" : "text-emerald-400"
                          }`}
                        >
                          {iOwe ? "Você deve" : "Te deve"}
                        </p>
                      </div>
                    </div>

                    <p
                      className={`text-lg font-black tabular-nums ${
                        iOwe ? "text-red-400" : "text-emerald-400"
                      }`}
                    >
                      {formatNzd(netAmount)}
                    </p>
                  </div>

                  <div className="divide-y divide-zinc-800/70 px-4">
                    {friend.items.map((it, idx) => {
                      const Icon = CAT_ICONS[it.category] ?? ShoppingCart;
                      return (
                        <div
                          key={`${it.expenseId}-${idx}`}
                          className="flex items-center justify-between py-3"
                        >
                          <div className="flex items-center gap-3">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-800 bg-zinc-950 text-zinc-300">
                              <Icon className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-xs font-bold text-white">
                                {it.description}
                              </p>
                              <p className="text-[11px] text-zinc-400">
                                {CAT_LABELS[it.category] ?? "Gasto"} ·{" "}
                                {it.direction === "pay" ? "sua parte" : `parte do ${friend.name}`}
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <p className="text-xs font-bold tabular-nums text-white">
                              {formatNzd(it.amount)}
                            </p>
                            <p className="text-[10px] text-zinc-500">
                              {formatShortDatePt(it.date)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5 border-t border-zinc-800 p-4">
                    {iOwe && (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => copyText(friend.revtag, `${friend.friendId}-tag`)}
                            className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-semibold text-zinc-200"
                          >
                            <span className="truncate">{friend.revtag}</span>
                            <span className="text-[11px] text-teal-400">
                              {copiedKey === `${friend.friendId}-tag` ? "Copiado" : "Copiar"}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => copyText(netAmount.toFixed(2), `${friend.friendId}-val`)}
                            className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-semibold text-zinc-200"
                          >
                            <span>{formatNzd(netAmount)}</span>
                            <span className="text-[11px] text-teal-400">
                              {copiedKey === `${friend.friendId}-val` ? "Copiado" : "Copiar"}
                            </span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => settleFriendExpenses(friend.friendId)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-teal-500/40 bg-teal-500/15 py-2.5 text-xs font-bold text-teal-200 transition hover:bg-teal-500/25"
                        >
                          <Check className="h-4 w-4" />
                          Marcar como pago
                        </button>
                      </>
                    )}

                    {theyOwe && (
                      <button
                        type="button"
                        onClick={() => settleFriendExpenses(friend.friendId)}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-2.5 text-xs font-bold text-zinc-200 transition hover:bg-zinc-900"
                      >
                        Marcar como recebido
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {friendsList.length === 0 && (
              <p className="rounded-2xl border border-dashed border-zinc-800 px-4 py-8 text-center text-xs text-zinc-500">
                Nenhum gasto dividido pendente.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}