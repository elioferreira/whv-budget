import { describe, expect, it } from "vitest";
import { parseNumber } from "@/lib/number";

describe("parseNumber", () => {
  it("lê formato brasileiro com milhar", () => {
    expect(parseNumber("1.234,56")).toBe(1234.56);
    expect(parseNumber("1.234.567,89")).toBe(1234567.89);
  });

  it("lê vírgula como decimal", () => {
    expect(parseNumber("1234,56")).toBe(1234.56);
    expect(parseNumber("23,95")).toBe(23.95);
  });

  it("lê ponto como decimal", () => {
    expect(parseNumber("23.95")).toBe(23.95);
    expect(parseNumber("1234.56")).toBe(1234.56);
  });

  it("lê formato americano com milhar", () => {
    expect(parseNumber("1,234.56")).toBe(1234.56);
  });

  it("ignora símbolos e texto inválido", () => {
    expect(parseNumber("R$ 1.234,56")).toBe(1234.56);
    expect(parseNumber("")).toBe(0);
    expect(parseNumber("abc")).toBe(0);
  });
});
