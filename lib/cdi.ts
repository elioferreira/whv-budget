export type CdiPoint = { date: string; rate: number };

/**
 * Fator acumulado do CDI diário (BCB) entre `fromIso` e hoje.
 * `rate` está em % ao dia. `pct` é o percentual do CDI (ex.: 102).
 */
export function cdiFactor(points: CdiPoint[], fromIso: string, untilIso: string, pct: number): number {
  if (!fromIso || points.length === 0) return 1;
  let factor = 1;
  for (const p of points) {
    if (p.date <= fromIso) continue;
    if (p.date > untilIso) continue;
    const daily = (p.rate / 100) * (pct / 100);
    factor *= 1 + daily;
  }
  return factor;
}
