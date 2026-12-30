import { describe, expect, it } from "vitest";
import { computeRows, computeWeeklyBase, paydaysInMonth } from "@/lib/calc";
import { DEFAULT_FIXED } from "@/lib/defaults";
import type { MonthEntry } from "@/types/budget";

describe("computeWeeklyBase", () => {
  it("calcula bruto, holiday pay, imposto e líquido", () => {
    const base = computeWeeklyBase(DEFAULT_FIXED);
    expect(base.gross).toBeCloseTo(958, 2);
    expect(base.holidayPay).toBeCloseTo(76.64, 2);
    expect(base.tax).toBeCloseTo(304.165, 2);
    expect(base.net).toBeCloseTo(730.475, 2);
  });
});

describe("computeRows", () => {
  const months = ["2027-09", "2027-10"];
  const sep: MonthEntry = {
    month: "2027-09",
    weeks: 2,
    acc_gross: 1000,
    acc_holiday_pay: 50,
    acc_tax: 550,
    acc_net: 500,
    fuel: 100,
    camping: 0,
    food: 0,
    internet: 0,
    leisure: 0,
    contingencies: 0,
  };
  const oct: MonthEntry = {
    month: "2027-10",
    weeks: 1,
    fuel: 0,
    camping: 0,
    food: 0,
    internet: 0,
    leisure: 0,
    contingencies: 0,
  };

  it("usa os valores gravados nos meses fechados, mesmo se a taxa mudar", () => {
    const changed = { ...DEFAULT_FIXED, hourly_rate: 100 };
    const rows = computeRows(changed, months, { "2027-09": sep, "2027-10": oct });
    expect(rows[0].net).toBe(500);
    expect(rows[0].gross).toBe(1000);
    expect(rows[0].savings).toBe(400);
    expect(rows[0].accumulated).toBe(400);
  });

  it("recalcula meses sem acumulado pela taxa atual", () => {
    const rows = computeRows(DEFAULT_FIXED, months, { "2027-09": sep, "2027-10": oct });
    expect(rows[1].net).toBeCloseTo(730.475, 2);
    expect(rows[1].accumulated).toBeCloseTo(400 + 730.475, 2);
  });

  it("mês sem registro fica zerado", () => {
    const rows = computeRows(DEFAULT_FIXED, months, {});
    expect(rows[0].weeks).toBe(0);
    expect(rows[0].savings).toBe(0);
    expect(rows[0].label).toBe("SET/27");
  });
});

describe("paydaysInMonth", () => {
  it("conta as sextas-feiras de setembro de 2027", () => {
    expect(paydaysInMonth(2027, 8, 5)).toBe(4);
  });
});
