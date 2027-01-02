"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

export type SyncTable =
  | "monthly_entries"
  | "fixed_data"
  | "quick_expenses"
  | "br_applications"
  | "fx_alerts";

export type SyncOp = {
  kind: "upsert" | "insert" | "update" | "delete";
  table: SyncTable;
  payload?: Record<string, unknown>;
  /** Payload alternativo quando o banco não tem as colunas `acc_*` (schema antigo). */
  fallbackPayload?: Record<string, unknown>;
  onConflict?: string;
  /** Colunas de igualdade para update/delete. */
  match?: Record<string, unknown>;
};

/** O banco não tem a tabela/coluna pedida (ex.: falta rodar o SQL do projeto). */
export function isMissingTableError(
  error: { code?: string; message?: string } | string | null | undefined,
): boolean {
  if (!error) return false;
  const code = typeof error === "string" ? "" : error.code ?? "";
  const msg = (typeof error === "string" ? error : error.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache") ||
    msg.includes("does not exist")
  );
}

/** Nome da tabela ausente, quando a mensagem do Supabase permite descobrir. */
export function missingTableName(
  error: { message?: string } | string | null | undefined,
): string | null {
  const msg = typeof error === "string" ? error : error?.message ?? "";
  const m = msg.match(/(?:table|relation)\s+'?(?:public\.)?([a-z0-9_]+)'?/i);
  return m ? m[1] : null;
}

type StoredOp = SyncOp & { id: string; createdAt: number };

export type SyncResult = {
  ok: boolean;
  queued: boolean;
  error?: string;
};

const MAX_QUEUE = 200;

const queueKey = (userId: string) => `whv:sync:${userId}`;

function readQueue(userId: string): StoredOp[] {
  try {
    const raw = localStorage.getItem(queueKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(userId: string, ops: StoredOp[]): void {
  try {
    if (ops.length === 0) localStorage.removeItem(queueKey(userId));
    else localStorage.setItem(queueKey(userId), JSON.stringify(ops.slice(-MAX_QUEUE)));
  } catch {}
}

export function pendingSyncCount(userId: string): number {
  return readQueue(userId).length;
}

function isNetworkError(error: { message?: string } | null | undefined): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = (error?.message ?? "").toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("fetch failed") ||
    msg.includes("load failed") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("timeout")
  );
}

type OpError = { message?: string } | null;

// O client genérico sem tipos de banco não aceita tabela dinâmica direto;
// usamos um tipo permissivo só aqui dentro.
type LooseClient = {
  from: (table: string) => {
    upsert: (values: Record<string, unknown>, opts?: { onConflict?: string }) => Promise<{ error: OpError }>;
    insert: (values: Record<string, unknown>) => Promise<{ error: OpError }>;
    update: (values: Record<string, unknown>) => { match: (m: Record<string, unknown>) => Promise<{ error: OpError }> };
    delete: () => { match: (m: Record<string, unknown>) => Promise<{ error: OpError }> };
  };
};

async function executeOp(supabase: SupabaseClient, op: SyncOp): Promise<OpError> {
  const db = supabase as unknown as LooseClient;
  const table = db.from(op.table);
  switch (op.kind) {
    case "upsert":
      return (await table.upsert(op.payload ?? {}, op.onConflict ? { onConflict: op.onConflict } : undefined)).error;
    case "insert":
      return (await table.insert(op.payload ?? {})).error;
    case "update":
      return (await table.update(op.payload ?? {}).match(op.match ?? {})).error;
    case "delete":
      return (await table.delete().match(op.match ?? {})).error;
  }
}

async function executeWithFallback(supabase: SupabaseClient, op: SyncOp): Promise<OpError> {
  const error = await executeOp(supabase, op);
  if (error && op.fallbackPayload && op.kind === "upsert") {
    return await executeOp(supabase, { ...op, payload: op.fallbackPayload, fallbackPayload: undefined });
  }
  return error;
}

/**
 * Salva no Supabase. Se cair a internet, guarda a operação numa fila local
 * e tenta de novo depois (ao voltar a conexão ou ao abrir o app).
 */
export async function syncWrite(
  supabase: SupabaseClient,
  userId: string,
  op: SyncOp,
): Promise<SyncResult> {
  try {
    const error = await executeWithFallback(supabase, op);
    if (!error) return { ok: true, queued: false };
    if (isNetworkError(error)) {
      writeQueue(userId, [
        ...readQueue(userId),
        { ...op, id: crypto.randomUUID(), createdAt: Date.now() },
      ]);
      return { ok: true, queued: true };
    }
    return { ok: false, queued: false, error: error.message || "Erro ao salvar." };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    writeQueue(userId, [
      ...readQueue(userId),
      { ...op, id: crypto.randomUUID(), createdAt: Date.now() },
    ]);
    return { ok: true, queued: true, error: message };
  }
}

/** Envia as operações pendentes, em ordem. Retorna quantas foram concluídas. */
export async function flushQueue(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const queue = readQueue(userId);
  if (queue.length === 0) return 0;

  let done = 0;
  let index = 0;
  for (; index < queue.length; index++) {
    const op = queue[index];
    try {
      const error = await executeWithFallback(supabase, op);
      if (!error) {
        done++;
        continue;
      }
      if (isNetworkError(error)) break; // ainda sem internet: tenta depois
      // Erro permanente (ex.: dado inválido): descarta para não travar a fila.
      done++;
    } catch {
      break;
    }
  }

  writeQueue(userId, queue.slice(index));
  return done;
}
