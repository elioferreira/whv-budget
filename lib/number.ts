/**
 * Converte texto digitado em número, aceitando formato brasileiro e
 * internacional: "1.234,56", "1,234.56", "1234,56", "23.95".
 * Pontos de milhar são removidos; só o último separador vale como decimal.
 */
export function parseNumber(str: string): number {
  let s = String(str ?? "")
    .trim()
    .replace(/[^0-9.,-]/g, "");
  if (!s) return 0;

  s = s.replace(/,/g, ".");

  const negative = s.startsWith("-");
  s = s.replace(/-/g, "");

  const parts = s.split(".");
  if (parts.length > 2) {
    const decimals = parts.pop() ?? "";
    s = `${parts.join("")}.${decimals}`;
  }

  const num = parseFloat(`${negative ? "-" : ""}${s}`);
  return Number.isNaN(num) ? 0 : num;
}

/** Formata número no padrão brasileiro (vírgula decimal) para exibir em input. */
export function formatDisplay(
  num: number,
  mode: "currency" | "percent" | "integer",
): string {
  if (mode === "integer") return String(Math.round(num || 0));
  if (mode === "currency") return (Number(num) || 0).toFixed(2).replace(".", ",");
  return String(Number((Number(num) || 0).toFixed(2))).replace(".", ",");
}
