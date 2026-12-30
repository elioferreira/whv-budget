import { describe, expect, it } from "vitest";
import { todayIsoLocal } from "@/lib/date";

describe("todayIsoLocal", () => {
  it("usa a data local e não UTC", () => {
    // 5 de janeiro de 2027 às 23:30 no fuso local
    expect(todayIsoLocal(new Date(2027, 0, 5, 23, 30))).toBe("2027-01-05");
  });

  it("preenche mês e dia com zero", () => {
    expect(todayIsoLocal(new Date(2027, 8, 3, 1, 0))).toBe("2027-09-03");
  });
});
