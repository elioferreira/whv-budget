import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import * as webpush from "web-push";

export const dynamic = "force-dynamic";

type ErApiResponse = {
  result?: string;
  rates?: Record<string, number>;
};

type AlertRow = {
  user_id: string;
  target: number;
  start_rate: number | null;
  active: boolean | null;
  last_notified_on: string | null;
};

type SubRow = {
  endpoint: string;
  user_id: string;
  p256dh: string;
  auth: string;
};

async function fetchRate(): Promise<number> {
  const res = await fetch("https://open.er-api.com/v6/latest/NZD", { cache: "no-store" });
  if (!res.ok) throw new Error("Erro ao buscar cotação");
  const json = (await res.json()) as ErApiResponse;
  const rate = Number(json?.rates?.BRL ?? 0);
  if (json?.result !== "success" || !Number.isFinite(rate) || rate <= 0) {
    throw new Error("Cotação inválida");
  }
  return rate;
}

function alertHit(rate: number, alert: AlertRow): boolean {
  const target = Number(alert.target);
  const start = Number(alert.start_rate ?? 0);
  const down = start > 0 && target < start;
  return down ? rate <= target : rate >= target;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatBrl(v: number): string {
  return `R$ ${v.toFixed(2).replace(".", ",")}`;
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  const isVercelCron = request.headers.get("x-vercel-cron") === "1";
  if (secret ? auth !== `Bearer ${secret}` : !isVercelCron) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: "SUPABASE_SECRET_KEY não configurada." }, { status: 500 });
  }
  if (!publicKey || !privateKey) {
    return NextResponse.json({ error: "Chaves VAPID não configuradas." }, { status: 500 });
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:whvfinance@example.com",
    publicKey,
    privateKey,
  );

  let rate: number;
  try {
    rate = await fetchRate();
  } catch {
    return NextResponse.json({ error: "Sem cotação agora." }, { status: 503 });
  }

  const admin = createAdminClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: alerts, error: alertsError } = await admin
    .from("fx_alerts")
    .select("user_id, target, start_rate, active, last_notified_on")
    .eq("active", true)
    .gt("target", 0);

  if (alertsError) {
    return NextResponse.json({ error: alertsError.message }, { status: 500 });
  }

  const rows = (alerts ?? []) as AlertRow[];
  if (rows.length === 0) {
    return NextResponse.json({ ok: true, rate, sent: 0 });
  }

  const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("endpoint, user_id, p256dh, auth")
    .in("user_id", userIds);

  const subsByUser = new Map<string, SubRow[]>();
  ((subs ?? []) as SubRow[]).forEach((s) => {
    const list = subsByUser.get(s.user_id) ?? [];
    list.push(s);
    subsByUser.set(s.user_id, list);
  });

  const today = todayIso();
  let sent = 0;

  for (const alert of rows) {
    const hit = alertHit(rate, alert);
    const alreadySent = alert.last_notified_on === today;

    if (hit && !alreadySent) {
      const userSubs = subsByUser.get(alert.user_id) ?? [];
      let delivered = 0;
      for (const sub of userSubs) {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            JSON.stringify({
              title: "WHV Finance · Cotação",
              body: `1 NZ$ = ${formatBrl(rate)}. Seu alerta de ${formatBrl(Number(alert.target))} foi atingido.`,
              url: "/protected",
            }),
          );
          delivered++;
        } catch (e) {
          const status = (e as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            await admin.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
          }
        }
      }
      sent += delivered;
      await admin
        .from("fx_alerts")
        .update({ last_notified_on: today })
        .eq("user_id", alert.user_id);
    } else if (!hit && alert.last_notified_on) {
      // Preço saiu do alvo: libera o aviso para a próxima vez que bater.
      await admin
        .from("fx_alerts")
        .update({ last_notified_on: null })
        .eq("user_id", alert.user_id);
    }
  }

  return NextResponse.json({ ok: true, rate, sent });
}
