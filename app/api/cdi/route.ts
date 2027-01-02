import { NextResponse } from "next/server";

type BcbPoint = { data: string; valor: string };

function isoFromBr(date: string): string {
  const [d, m, y] = date.split("/");
  if (!d || !m || !y) return "";
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

function brFromIso(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return "";
  return `${d}/${m}/${y}`;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const fromParam = url.searchParams.get("from") ?? "";
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  let fromIso = todayIso;
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromParam)) {
    const parsed = new Date(`${fromParam}T00:00:00`);
    if (!Number.isNaN(parsed.getTime()) && parsed <= today) fromIso = fromParam;
  }

  try {
    const res = await fetch(
      `https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=${encodeURIComponent(brFromIso(fromIso))}&dataFinal=${encodeURIComponent(brFromIso(todayIso))}`,
      { next: { revalidate: 3600 } },
    );
    if (!res.ok) throw new Error("Erro ao buscar CDI");
    const json = (await res.json()) as BcbPoint[];
    const points = (Array.isArray(json) ? json : [])
      .map((p) => ({
        date: isoFromBr(String(p.data ?? "")),
        rate: Number(String(p.valor ?? "").replace(",", ".")),
      }))
      .filter((p) => p.date && Number.isFinite(p.rate) && p.rate >= 0);
    return NextResponse.json({ points, source: "bcb" });
  } catch {
    return NextResponse.json({ points: [], source: "fallback" });
  }
}
