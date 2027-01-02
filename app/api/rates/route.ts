import { NextResponse } from "next/server";

type RatePoint = { data: string; valor: string };

async function fetchSeries(id: number): Promise<number> {
  const res = await fetch(
    `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${id}/dados/ultimos/1?formato=json`,
    { next: { revalidate: 3600 } },
  );
  if (!res.ok) throw new Error("Erro ao buscar taxa");
  const json = (await res.json()) as RatePoint[];
  const valor = Number(String(json?.[0]?.valor ?? "").replace(",", "."));
  if (!Number.isFinite(valor) || valor <= 0) throw new Error("Taxa inválida");
  return valor;
}

export async function GET() {
  try {
    const [selic, cdi] = await Promise.all([fetchSeries(432), fetchSeries(1178)]);
    return NextResponse.json({ selic, cdi, source: "bcb" });
  } catch {
    return NextResponse.json({ selic: 13.75, cdi: 13.65, source: "fallback" });
  }
}
