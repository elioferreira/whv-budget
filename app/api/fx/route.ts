import { NextResponse } from "next/server";

type ErApiResponse = {
  result?: string;
  rates?: Record<string, number>;
  time_last_update_unix?: number;
};

export async function GET() {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/NZD", {
      next: { revalidate: 3600 },
    });
    if (!res.ok) throw new Error("Erro ao buscar cotação");
    const json = (await res.json()) as ErApiResponse;
    const rate = Number(json?.rates?.BRL ?? 0);
    if (json?.result !== "success" || !Number.isFinite(rate) || rate <= 0) {
      throw new Error("Cotação inválida");
    }
    return NextResponse.json({
      rate,
      updatedAt: json.time_last_update_unix ? json.time_last_update_unix * 1000 : Date.now(),
      source: "er-api",
    });
  } catch {
    return NextResponse.json({ rate: 0, updatedAt: null, source: "fallback" });
  }
}
